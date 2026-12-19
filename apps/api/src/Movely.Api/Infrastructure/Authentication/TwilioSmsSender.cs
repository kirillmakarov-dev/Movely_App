using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Movely.Api.Modules.Identity;
using Movely.Api.Shared.Errors;

namespace Movely.Api.Infrastructure.Authentication;

public sealed class TwilioSmsSender(HttpClient client, IConfiguration configuration) : ISmsSender
{
    public async Task SendVerificationCodeAsync(string normalizedPhone, string code, CancellationToken cancellationToken = default)
    {
        var options = SmsOptions.Read(configuration);
        if (!options.Configured)
            throw new ApiException("SMS_NOT_CONFIGURED", "SMS unavailable.", 503);
        if (!Regex.IsMatch(normalizedPhone, @"\A\+9725[0-9]{8}\z"))
            throw new ApiException("INVALID_PHONE_NUMBER", "An Israeli mobile number is required.");

        using var request = new HttpRequestMessage(HttpMethod.Post,
            $"https://api.twilio.com/2010-04-01/Accounts/{options.AccountSid}/Messages.json");
        var key = Encoding.ASCII.GetBytes(options.ApiKeySid + ":" + options.ApiKeySecret);
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(key));
        request.Content = new FormUrlEncodedContent(new Dictionary<string, string> {
            ["To"] = normalizedPhone,
            ["MessagingServiceSid"] = options.MessagingServiceSid,
            ["Body"] = $"Movely: {code}. Never share this code."
        });

        try
        {
            // Do not retry a paid operation after an uncertain network response.
            using var response = await client.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode) throw Unavailable();
            using var receipt = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken),
                cancellationToken: cancellationToken);
            if (receipt.RootElement.ValueKind != JsonValueKind.Object ||
                !receipt.RootElement.TryGetProperty("sid", out var sid) || sid.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(sid.GetString()) ||
                !receipt.RootElement.TryGetProperty("status", out var status) || status.ValueKind != JsonValueKind.String ||
                status.GetString() is not ("accepted" or "queued" or "sending" or "sent" or "delivered")) throw Unavailable();
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested) { throw Unavailable(); }
        catch (Exception error) when (error is HttpRequestException or IOException or JsonException) { throw Unavailable(); }
    }

    private static ApiException Unavailable() => new("SMS_DELIVERY_FAILED", "Could not confirm SMS submission.", 503);
}
