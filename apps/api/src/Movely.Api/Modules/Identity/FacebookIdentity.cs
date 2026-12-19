using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Movely.Api.Shared.Errors;
using Movely.Api.Shared.Time;

namespace Movely.Api.Modules.Identity;

public sealed class FacebookOptions
{
    public bool Enabled { get; init; }
    public string AppId { get; init; } = "";
    public string AppSecret { get; init; } = "";
    public string GraphVersion { get; init; } = "";

    public bool Configured => Enabled && IsId(AppId) &&
        Regex.IsMatch(AppSecret, @"\A[a-fA-F0-9]{32}\z") &&
        Regex.IsMatch(GraphVersion, @"\Av[1-9][0-9]?\.0\z");

    internal static bool IsId(string? value) => value is not null && Regex.IsMatch(value, @"\A[1-9][0-9]{4,29}\z");
    public static FacebookOptions Read(IConfiguration configuration) =>
        configuration.GetSection("Auth:Facebook").Get<FacebookOptions>() ?? new();
}

public sealed record FacebookIdentity(string Subject, string FirstName, string LastName);

public interface IFacebookIdentityVerifier
{
    Task<FacebookIdentity> VerifyAsync(string credential, CancellationToken cancellationToken);
}

// Read only public_profile. Email and app roles never participate in account selection.
public sealed class FacebookIdentityVerifier(HttpClient client, IConfiguration configuration, IClock clock)
    : IFacebookIdentityVerifier
{
    private sealed record Inspection([property: JsonPropertyName("data")] TokenData? Data);
    private sealed record TokenData(
        [property: JsonPropertyName("is_valid")] bool Valid,
        [property: JsonPropertyName("app_id")] string? AppId,
        [property: JsonPropertyName("type")] string? Type,
        [property: JsonPropertyName("user_id")] string? UserId,
        [property: JsonPropertyName("expires_at")] long ExpiresAt,
        [property: JsonPropertyName("data_access_expires_at")] long? DataExpiresAt);
    private sealed record Profile(
        [property: JsonPropertyName("id")] string? Id,
        [property: JsonPropertyName("first_name")] string? FirstName,
        [property: JsonPropertyName("last_name")] string? LastName);

    private static ApiException Invalid() => new("INVALID_AUTH_CREDENTIAL", "Invalid Facebook credential.", 401);
    private static ApiException Unavailable() => new("AUTH_PROVIDER_UNAVAILABLE", "Facebook sign-in unavailable.", 503);

    public async Task<FacebookIdentity> VerifyAsync(string credential, CancellationToken cancellationToken)
    {
        var options = FacebookOptions.Read(configuration);
        if (!options.Configured)
            throw new ApiException("AUTH_NOT_CONFIGURED", "Facebook sign-in disabled.", 503);
        if (string.IsNullOrWhiteSpace(credential) || credential.Length > 4096 ||
            credential.Any(c => c < 33 || c > 126)) throw Invalid();

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromSeconds(10));
        var root = $"https://graph.facebook.com/{options.GraphVersion}/";
        try
        {
            var inspection = await ReadAsync<Inspection>(
                root + "debug_token?input_token=" + Uri.EscapeDataString(credential),
                options.AppId + "|" + options.AppSecret, deadline.Token);
            var data = inspection.Data;
            var now = clock.UtcNow.ToUnixTimeSeconds();
            if (data is not { Valid: true, Type: "USER" } || data.AppId != options.AppId ||
                !FacebookOptions.IsId(data.UserId) || data.ExpiresAt <= now ||
                (data.DataExpiresAt.HasValue && data.DataExpiresAt <= now)) throw Invalid();

            var proof = HMACSHA256.HashData(Encoding.UTF8.GetBytes(options.AppSecret), Encoding.UTF8.GetBytes(credential));
            var profile = await ReadAsync<Profile>(
                root + "me?fields=id,first_name,last_name&appsecret_proof=" + Convert.ToHexStringLower(proof),
                credential, deadline.Token);
            if (profile.Id != data.UserId || string.IsNullOrWhiteSpace(profile.FirstName)) throw Invalid();
            return new FacebookIdentity($"{options.AppId}:{data.UserId}", Name(profile.FirstName), Name(profile.LastName));
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested) { throw Unavailable(); }
        catch (Exception error) when (error is HttpRequestException or IOException or JsonException or FormatException)
        {
            // Never propagate provider responses, URL parameters or credentials.
            throw Unavailable();
        }
    }

    private static string Name(string? value)
    {
        var text = value?.Trim() ?? "";
        if (text.Any(char.IsControl)) throw Invalid();
        if (text.Length <= 100) return text;
        return text[..(char.IsHighSurrogate(text[99]) ? 99 : 100)];
    }

    private async Task<T> ReadAsync<T>(string url, string bearer, CancellationToken token) where T : class
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        using var response = await client.SendAsync(request, token);
        if (response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            throw Invalid();
        if (!response.IsSuccessStatusCode) throw Unavailable();
        return await response.Content.ReadFromJsonAsync<T>(token) ?? throw Unavailable();
    }
}
