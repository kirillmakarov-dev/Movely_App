using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore;
using Movely.Api.Data;
using Movely.Api.Infrastructure.Authentication;
using Movely.Api.Modules.Identity;
using Movely.Api.Shared.Errors;

namespace Movely.Api.Tests;

public sealed class SmsDeliveryTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly Dictionary<string, string?> Settings = new()
    {
        ["Sms:Mode"] = "Twilio",
        ["Sms:ApiKeySid"] = "SK" + new string('b', 32),
        ["Sms:ApiKeySecret"] = new string('c', 32),
        ["Sms:AccountSid"] = "AC" + new string('a', 32),
        ["Sms:MessagingServiceSid"] = "MG" + new string('d', 32),
    };

    [Theory]
    [InlineData("queued", "+972501234567", true, 1)]
    [InlineData("failed", "+972501234567", false, 1)]
    [InlineData("timeout", "+972501234567", false, 1)]
    [InlineData("queued", "+15550123456", false, 0)]
    [InlineData("queued", "+97221234567", false, 0)]
    public async Task OnlyIsraeliMobilesCanReceiveCodesAndFailuresAreNotRetried(
        string status, string phone, bool success, int calls)
    {
        var stub = new FakeDelivery(status);
        var config = new ConfigurationBuilder().AddInMemoryCollection(Settings).Build();
        using var http = new HttpClient(stub);
        var sender = new TwilioSmsSender(http, config);
        if (success) await sender.SendVerificationCodeAsync(phone, "123456");
        else
        {
            var error = await Assert.ThrowsAsync<ApiException>(() => sender.SendVerificationCodeAsync(phone, "123456"));
            Assert.DoesNotContain(phone, error.Message);
            Assert.DoesNotContain("123456", error.Message);
        }
        Assert.Equal(calls, stub.Calls);
    }

    [Fact]
    public async Task UnsupportedDeliveryLeavesExistingVerifiedPhoneIntact()
    {
        using var app = factory.WithWebHostBuilder(builder =>
            builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(
                new Dictionary<string, string?> { ["Sms:Mode"] = "Disabled" })));
        using var client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        async Task GetToken()
        {
            var token = await client.GetFromJsonAsync<IdentityEndpoints.CsrfResponse>("/api/v1/auth/csrf");
            client.DefaultRequestHeaders.Remove("X-CSRF-TOKEN");
            client.DefaultRequestHeaders.Add("X-CSRF-TOKEN", token!.RequestToken);
        }
        await GetToken();
        var login = await client.PostAsJsonAsync("/api/v1/auth/google/sign-in",
            new GoogleSignInRequest($"dev-google:{Guid.NewGuid():N}:sms@example.com:Avi:Test", ConsentFixtures.Acceptance));
        login.EnsureSuccessStatusCode();
        var user = await login.Content.ReadFromJsonAsync<CurrentUserDto>(ApiJson.Options);
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<MovelyDbContext>();
        var stored = await db.Users.SingleAsync(x => x.Id == user!.Id);
        stored.Phone = "+972501111111";
        stored.PhoneVerified = true;
        await db.SaveChangesAsync();
        await GetToken();
        var failed = await client.PostAsJsonAsync("/api/v1/auth/phone/request-code", new PhoneRequestCodeRequest("0501234567"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, failed.StatusCode);
        await db.Entry(stored).ReloadAsync();
        Assert.True(stored.PhoneVerified);
        Assert.Equal("+972501111111", stored.Phone);
        Assert.False(await db.PhoneVerifications.AnyAsync(x => x.UserId == stored.Id));
    }

    private sealed class FakeDelivery(string status) : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Calls++;
            Assert.Equal(HttpMethod.Post, request.Method);
            Assert.Equal("api.twilio.com", request.RequestUri!.Host);
            Assert.Equal("Basic", request.Headers.Authorization!.Scheme);
            var body = await request.Content!.ReadAsStringAsync(token);
            Assert.Contains("To=%2B972501234567", body);
            Assert.Contains("MessagingServiceSid=MG", body);
            Assert.Contains("123456", body);
            if (status == "timeout") throw new TaskCanceledException("123456");
            return new HttpResponseMessage(HttpStatusCode.Created) { Content = JsonContent.Create(new { status, sid = "SM-test" }) };
        }
    }
}
