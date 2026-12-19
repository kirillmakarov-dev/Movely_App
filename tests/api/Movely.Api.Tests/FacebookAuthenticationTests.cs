using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Movely.Api.Data;
using Movely.Api.Modules.Identity;
using Movely.Api.Shared.Errors;

namespace Movely.Api.Tests;

public sealed class FacebookAuthenticationTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private const string Path = "/api/v1/auth/facebook/sign-in";
    private static readonly Dictionary<string, string?> Settings = new()
    {
        ["Auth:Facebook:Enabled"] = "true",
        ["Auth:Facebook:AppId"] = "123456",
        ["Auth:Facebook:GraphVersion"] = "v22.0",
        ["Auth:Facebook:AppSecret"] = new string('a', 32)
    };

    [Fact]
    public async Task UnconfiguredProviderNeverExposesCredentialsOrStartsLogin()
    {
        using var client = Client(factory);
        var capabilities = await client.GetFromJsonAsync<AuthCapabilities>("/api/v1/auth/capabilities");
        Assert.False(capabilities!.FacebookSignInAvailable);
        Assert.Null(capabilities.FacebookAppId);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await SignIn(client, false)).StatusCode);
    }

    [Fact]
    public async Task LoginRequiresCsrfAndFirstRegistrationRequiresConsentAndCreatesOnlyOneCustomer()
    {
        using var app = Configured("Testing");
        using var client = Client(app);
        var body = await client.GetStringAsync("/api/v1/auth/capabilities");
        Assert.Contains("\"facebookSignInAvailable\":true", body);
        Assert.DoesNotContain(Settings["Auth:Facebook:AppSecret"]!, body);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(Path, new { credential = "test" })).StatusCode);
        var consent = await SignIn(client, false);
        Assert.Equal(HttpStatusCode.BadRequest, consent.StatusCode);
        Assert.Contains("POLICY_ACCEPTANCE_REQUIRED", await consent.Content.ReadAsStringAsync());
        var response = await SignIn(client, true);
        response.EnsureSuccessStatusCode();
        var user = await response.Content.ReadFromJsonAsync<CurrentUserDto>(ApiJson.Options);
        Assert.Equal(UserRole.Customer, user!.Role);
        Assert.False(user.PhoneVerified);
        Assert.Null(user.Email);
        Assert.True(user.HasCurrentPolicyAcceptance);
        using var returning = Client(app);
        (await SignIn(returning, false)).EnsureSuccessStatusCode();
        Assert.Equal(user.Id, (await returning.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me", ApiJson.Options))!.Id);
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<MovelyDbContext>();
        var identity = await db.UserAuthIdentities.SingleAsync(x => x.UserId == user.Id);
        Assert.Equal(AuthProvider.Facebook, identity.Provider);
        Assert.Equal("123456:67890", identity.ProviderSubject);
        Assert.Single(await db.PolicyAcceptances.Where(x => x.UserId == user.Id).ToListAsync());
    }

    [Fact]
    public async Task ProductionCannotRegisterUsingDraftPolicies()
    {
        using var app = Configured("Production");
        using var client = Client(app);
        var response = await SignIn(client, true);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Contains("LEGAL_NOT_READY", await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("wrong-app")]
    [InlineData("wrong-user")]
    [InlineData("invalid")]
    [InlineData("expired")]
    [InlineData("expired-data")]
    [InlineData("page")]
    [InlineData("offline")]
    [InlineData("valid")]
    public async Task InspectionAndProfileMustAgree(string scenario)
    {
        using var http = new HttpClient(new GraphStub(scenario));
        var config = new ConfigurationBuilder().AddInMemoryCollection(Settings).Build();
        var verifier = new FacebookIdentityVerifier(http, config, new Movely.Api.Shared.Time.SystemClock());
        if (scenario == "valid")
        {
            var identity = await verifier.VerifyAsync("test.user.token", default);
            Assert.Equal("123456:67890", identity.Subject);
            Assert.Equal("Avi", identity.FirstName);
            return;
        }
        var failure = await Assert.ThrowsAsync<ApiException>(() => verifier.VerifyAsync("test.user.token", default));
        Assert.DoesNotContain("test.user.token", failure.Message);
    }

    private sealed class GraphStub(string scenario) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal("graph.facebook.com", request.RequestUri!.Host);
            Assert.Equal("https", request.RequestUri.Scheme);
            if (scenario == "offline") throw new HttpRequestException("test.user.token");
            if (request.RequestUri.AbsolutePath == "/v22.0/debug_token")
            {
                Assert.Equal("123456|" + Settings["Auth:Facebook:AppSecret"], request.Headers.Authorization?.Parameter);
                return Reply(new { data = new {
                    app_id = scenario == "wrong-app" ? "98765" : "123456", user_id = "67890",
                    type = scenario == "page" ? "PAGE" : "USER", is_valid = scenario != "invalid",
                    expires_at = scenario == "expired" ? 1 : 4102444800L,
                    data_access_expires_at = scenario == "expired-data" ? 1 : 4102444800L
                }});
            }
            Assert.Equal("/v22.0/me", request.RequestUri.AbsolutePath);
            Assert.DoesNotContain("test.user.token", request.RequestUri.Query);
            Assert.Equal("test.user.token", request.Headers.Authorization?.Parameter);
            return Reply(new { id = scenario == "wrong-user" ? "98989" : "67890", first_name = "Avi" });
        }

        private static Task<HttpResponseMessage> Reply(object data) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(data) });
    }

    private sealed class KnownUser : IFacebookIdentityVerifier
    {
        public Task<FacebookIdentity> VerifyAsync(string credential, CancellationToken cancellationToken) =>
            Task.FromResult(new FacebookIdentity("123456:67890", "Avi", ""));
    }

    private WebApplicationFactory<Program> Configured(string environment) =>
        factory.WithWebHostBuilder(builder => {
            builder.UseEnvironment(environment);
            builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(Settings));
            builder.ConfigureTestServices(services => {
                services.RemoveAll<IFacebookIdentityVerifier>();
                services.AddSingleton<IFacebookIdentityVerifier>(new KnownUser());
            });
        });

    private static HttpClient Client(WebApplicationFactory<Program> app) =>
        app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });

    private static async Task<HttpResponseMessage> SignIn(HttpClient client, bool register)
    {
        var token = await client.GetFromJsonAsync<IdentityEndpoints.CsrfResponse>("/api/v1/auth/csrf");
        client.DefaultRequestHeaders.Remove("X-CSRF-TOKEN");
        client.DefaultRequestHeaders.Add("X-CSRF-TOKEN", token!.RequestToken);
        return await client.PostAsJsonAsync(Path, new FacebookSignInRequest("test", register ? ConsentFixtures.Acceptance : null));
    }
}
