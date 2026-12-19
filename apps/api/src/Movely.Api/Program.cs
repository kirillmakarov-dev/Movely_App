using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Antiforgery;
using System.Text.Json.Serialization;
using Movely.Api.Data;
using Movely.Api.Infrastructure.Authentication;
using Movely.Api.Modules.Identity;
using Movely.Api.Modules.MoveRequests;
using Movely.Api.Modules.Localities;
using Movely.Api.Modules.Marketplace;
using Movely.Api.Modules.Businesses;
using Movely.Api.Modules.Support;
using Movely.Api.Shared.Errors;

var migrate = args is ["--migrate"];
var builder = WebApplication.CreateBuilder(migrate ? [] : args);
var hosted = builder.Configuration.GetValue<bool>("Hosting:RequireConfiguration");
if (hosted)
{
    var configuration = builder.Configuration;
    var session = configuration["Security:SessionPepper"];
    var otp = configuration["Security:OtpPepper"];
    var connection = configuration.GetConnectionString("MovelyDb");
    if (!builder.Environment.IsProduction() || string.IsNullOrWhiteSpace(connection) ||
        connection.Contains("Password=postgres", StringComparison.OrdinalIgnoreCase) ||
        string.IsNullOrWhiteSpace(session) || session.Length < 32 ||
        string.IsNullOrWhiteSpace(otp) || otp.Length < 32 || session == otp ||
        configuration["AllowedHosts"] is null or "" or "*")
        throw new InvalidOperationException("Incomplete hosted database, host or security configuration.");

    var facebook = FacebookOptions.Read(configuration);
    if (facebook.Enabled && !facebook.Configured)
        throw new InvalidOperationException("Facebook sign-in was enabled with an incomplete configuration.");

    var sms = SmsOptions.Read(configuration);
    if (sms.TwilioEnabled && !sms.Configured)
        throw new InvalidOperationException("SMS was enabled with an incomplete configuration.");

    builder.Services.AddDataProtection().SetApplicationName("Movely").PersistKeysToFileSystem(new DirectoryInfo("/keys"));
    builder.Services.PostConfigure<AntiforgeryOptions>(options => options.Cookie.SecurePolicy = CookieSecurePolicy.Always);
}

builder.Services.AddDbContext<MovelyDbContext>(options =>
{
    var connectionString = builder.Configuration.GetConnectionString("MovelyDb") ??
        "Host=localhost;Port=5432;Database=movely_dev;Username=postgres;Password=postgres";

    options.UseNpgsql(connectionString);
});

builder.Services.AddHealthChecks();
builder.Services.AddRouting();
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddHttpContextAccessor();
builder.Services.AddMovelyAuthentication(builder.Configuration, builder.Environment);
builder.Services.AddMoveRequestsModule(builder.Configuration);
builder.Services.AddLocalitiesModule();
builder.Services.AddMarketplaceModule();
builder.Services.AddBusinessesModule();
builder.Services.AddSupportModule(builder.Configuration);
builder.Services.AddCors(options =>
{
    var allowedOrigins =
        builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ??
        ["http://localhost:3000"];

    options.AddPolicy("WebApp", policy =>
    {
        policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

var app = builder.Build();
if (migrate)
{
    if (!hosted) throw new InvalidOperationException("Use the hosted configuration for the migration job.");
    await using var scope = app.Services.CreateAsyncScope();
    var database = scope.ServiceProvider.GetRequiredService<MovelyDbContext>();
    await database.Database.MigrateAsync();
    return;
}

app.UseMiddleware<ApiExceptionMiddleware>();
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api/v1"))
    {
        // Apply when headers are sent, including errors whose handler clears the response.
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.CacheControl = "no-store";
            return Task.CompletedTask;
        });
    }
    await next();
});
app.UseCors("WebApp");
app.UseMovelySecurity();
app.UseRateLimiter();

app.MapGet("/health", () =>
{
    return Results.Ok(new
    {
        status = "healthy",
        utcNow = DateTimeOffset.UtcNow
    });
});

app.MapGet("/ready", async (MovelyDbContext db, CancellationToken token) =>
{
    try
    {
        // Verify that the runtime role can read the migrated schema.
        _ = await db.Users.AsNoTracking().AnyAsync(token);
        return Results.NoContent();
    }
    catch (Exception) when (!token.IsCancellationRequested)
    {
        return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
});

app.MapIdentityEndpoints();
app.MapMoveRequestEndpoints();
app.MapLocalityEndpoints();
app.MapMarketplaceEndpoints();
app.MapBusinessEndpoints();
app.MapSupportEndpoints();

app.Run();

public partial class Program
{
}
