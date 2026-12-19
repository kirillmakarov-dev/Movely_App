namespace Movely.Api.Infrastructure.Authentication;

public sealed class SmsOptions
{
    public string Mode { get; set; } = "Development";
    public string AccountSid { get; set; } = "";
    public string ApiKeySid { get; set; } = "";
    public string ApiKeySecret { get; set; } = "";
    public string MessagingServiceSid { get; set; } = "";

    public bool TwilioEnabled => string.Equals(Mode, "Twilio", StringComparison.OrdinalIgnoreCase);
    public bool Configured => TwilioEnabled && IsSid(AccountSid, "AC") && IsSid(ApiKeySid, "SK")
        && IsSid(MessagingServiceSid, "MG") && ApiKeySecret.Length >= 20 && !ApiKeySecret.Any(char.IsWhiteSpace);

    private static bool IsSid(string value, string prefix) =>
        value.Length == 34 && value.StartsWith(prefix, StringComparison.Ordinal) && value.Skip(2).All(char.IsAsciiHexDigit);

    public static SmsOptions Read(IConfiguration configuration) =>
        configuration.GetSection("Sms").Get<SmsOptions>() ?? new();
}

