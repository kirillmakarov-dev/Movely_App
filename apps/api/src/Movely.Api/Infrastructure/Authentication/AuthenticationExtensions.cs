using Microsoft.AspNetCore.Authentication;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Movely.Api.Data;
using Movely.Api.Modules.Identity;
using Movely.Api.Shared.Authorization;
using Movely.Api.Shared.Time;

namespace Movely.Api.Infrastructure.Authentication;

public static class AuthenticationExtensions
{
    public static IServiceCollection AddMovelyAuthentication(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        services.AddHttpContextAccessor();
        services.AddSingleton<IConsentReleaseGate, ConsentReleaseGate>();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddSingleton<IClock, Movely.Api.Shared.Time.SystemClock>();
        var sessionPepper = configuration["Security:SessionPepper"];
        var otpPepper = configuration["Security:OtpPepper"];
        if (!string.IsNullOrWhiteSpace(sessionPepper) && !string.IsNullOrWhiteSpace(otpPepper))
        {
            SecurityTokenHasher.Configure(sessionPepper, otpPepper);
        }
        // The inspection endpoint includes a user credential in the query string.
        services.AddHttpClient<IFacebookIdentityVerifier, FacebookIdentityVerifier>(client =>
            client.MaxResponseContentBufferSize = 64 * 1024)
            .RemoveAllLoggers()
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
        services.AddSingleton<IGoogleTokenValidator, GoogleTokenValidator>();
        services.AddScoped<IGoogleIdentityVerifier>(sp =>
        {
            var options = sp.GetRequiredService<IConfiguration>().GetSection("Auth:Google").Get<GoogleAuthOptions>() ?? new GoogleAuthOptions();
            if (options.IsGoogleConfigured)
                return new GoogleTokenVerifier(options, sp.GetRequiredService<IGoogleTokenValidator>());
            if ((!environment.IsDevelopment() && !environment.IsEnvironment("Testing")) || !string.Equals(options.Mode, "Development", StringComparison.OrdinalIgnoreCase))
            {
                return new UnsupportedGoogleIdentityVerifier();
            }

            return new DevelopmentGoogleIdentityVerifier(options);
        });
        services.AddHttpClient<TwilioSmsSender>(client => {
            client.Timeout = TimeSpan.FromSeconds(10);
            client.MaxResponseContentBufferSize = 64 * 1024;
        }).RemoveAllLoggers().ConfigurePrimaryHttpMessageHandler(() =>
            new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
        services.AddRateLimiter(rate => rate.AddPolicy("PhoneDelivery", context =>
            RateLimitPartition.GetFixedWindowLimiter(context.User.FindFirst("movely_user_id")?.Value ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(15), QueueLimit = 0 })));
        services.AddScoped<ISmsSender>(sp =>
        {
            var options = SmsOptions.Read(sp.GetRequiredService<IConfiguration>());
            if (options.Configured) return sp.GetRequiredService<TwilioSmsSender>();
            if ((!environment.IsDevelopment() && !environment.IsEnvironment("Testing")) || !string.Equals(options.Mode, "Development", StringComparison.OrdinalIgnoreCase))
            {
                return new UnsupportedSmsSender();
            }

            return new DevelopmentSmsSender(sp.GetRequiredService<ILogger<DevelopmentSmsSender>>());
        });
        services.AddScoped<ISessionService, SessionService>();
        services.AddSingleton<IAuthAbuseGuard, AuthAbuseGuard>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IPhoneNormalizer, IsraeliPhoneNormalizer>();
        services.AddScoped<IOtpCodeHasher, OtpCodeHasher>();
        services.AddScoped<IGoogleIdentityLinker, GoogleIdentityLinker>();
        services.AddAuthentication(AuthenticationConstants.Scheme)
            .AddScheme<AuthenticationSchemeOptions, SessionAuthenticationHandler>(AuthenticationConstants.Scheme, _ => { });

        services.AddMovelyAuthorization();

        services.AddAntiforgery(options =>
        {
            options.Cookie.Name = AuthenticationConstants.CsrfCookieName;
            options.Cookie.HttpOnly = false;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.HeaderName = "X-CSRF-TOKEN";
        });

        return services;
    }

    public static void UseMovelySecurity(this WebApplication app)
    {
        app.UseAuthentication();
        app.UseAuthorization();
        app.Use(async (context, next) =>
        {
            if (HttpMethods.IsPost(context.Request.Method) ||
                HttpMethods.IsPut(context.Request.Method) ||
                HttpMethods.IsPatch(context.Request.Method) ||
                HttpMethods.IsDelete(context.Request.Method))
            {
                if (!context.Request.Path.StartsWithSegments("/health") &&
                    !context.Request.Path.StartsWithSegments("/api/v1/auth/csrf"))
                {
                    var antiforgery = context.RequestServices.GetRequiredService<IAntiforgery>();
                    try
                    {
                        await antiforgery.ValidateRequestAsync(context);
                    }
                    catch (AntiforgeryValidationException ex)
                    {
                        context.Response.StatusCode = StatusCodes.Status400BadRequest;
                        await context.Response.WriteAsJsonAsync(new
                        {
                            errorCode = "INVALID_CSRF_TOKEN",
                            message = ex.Message,
                            details = Array.Empty<string>(),
                            correlationId = context.TraceIdentifier
                        });
                        return;
                    }
                }
            }

            await next();
        });
    }
}
