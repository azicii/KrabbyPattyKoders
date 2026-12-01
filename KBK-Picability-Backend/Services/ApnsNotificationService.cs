using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Picability.Services
{
    public static class ApnsNotificationService
    {
        private static readonly HttpClient Client = new()
        {
            Timeout = TimeSpan.FromSeconds(15)
        };

        private static readonly object TokenLock = new();
        private static string? CachedToken;
        private static DateTimeOffset TokenCreatedAt;

        private static string Base64Url(byte[] bytes)
        {
            return Convert.ToBase64String(bytes)
                .TrimEnd('=')
                .Replace('+', '-')
                .Replace('/', '_');
        }

        private static string GetProviderToken(
            IConfiguration configuration)
        {
            lock (TokenLock)
            {
                var now = DateTimeOffset.UtcNow;

                if (CachedToken != null &&
                    now - TokenCreatedAt < TimeSpan.FromMinutes(45))
                {
                    return CachedToken;
                }

                var keyId = configuration["Apns:KeyId"];
                var teamId = configuration["Apns:TeamId"];
                var privateKey = configuration["Apns:PrivateKey"];

                if (string.IsNullOrWhiteSpace(keyId) ||
                    string.IsNullOrWhiteSpace(teamId) ||
                    string.IsNullOrWhiteSpace(privateKey))
                {
                    throw new InvalidOperationException(
                        "APNs credentials are not configured.");
                }

                var header = Base64Url(
                    JsonSerializer.SerializeToUtf8Bytes(new
                    {
                        alg = "ES256",
                        kid = keyId
                    }));

                var claims = Base64Url(
                    JsonSerializer.SerializeToUtf8Bytes(new
                    {
                        iss = teamId,
                        iat = now.ToUnixTimeSeconds()
                    }));

                var unsignedToken = $"{header}.{claims}";

                using var signer = ECDsa.Create();

                signer.ImportFromPem(
                    privateKey.Replace("\\n", "\n").Trim());

                var signature = signer.SignData(
                    Encoding.UTF8.GetBytes(unsignedToken),
                    HashAlgorithmName.SHA256,
                    DSASignatureFormat.IeeeP1363FixedFieldConcatenation);

                CachedToken =
                    $"{unsignedToken}.{Base64Url(signature)}";

                TokenCreatedAt = now;

                return CachedToken;
            }
        }

        public static async Task<(bool Sent, bool Remove, string Error)>
            SendAsync(
                IConfiguration configuration,
                string deviceToken,
                string title,
                string body,
                bool sandbox = false)
        {
            if (string.IsNullOrWhiteSpace(deviceToken) ||
                deviceToken.Length > 512 ||
                deviceToken.Length % 2 != 0 ||
                !deviceToken.All(Uri.IsHexDigit))
            {
                return (false, false, "Invalid device token.");
            }

            var bundleId = configuration["Apns:BundleId"];

            if (string.IsNullOrWhiteSpace(bundleId))
            {
                return (false, false, "APNs bundle ID is missing.");
            }

            var host = sandbox
                ? "https://api.sandbox.push.apple.com"
                : "https://api.push.apple.com";

            try
            {
                using var request = new HttpRequestMessage(
                    HttpMethod.Post,
                    $"{host}/3/device/{deviceToken}");

                request.Version = HttpVersion.Version20;
                request.VersionPolicy =
                    HttpVersionPolicy.RequestVersionExact;

                request.Headers.Authorization =
                    new AuthenticationHeaderValue(
                        "bearer",
                        GetProviderToken(configuration));

                request.Headers.Add("apns-topic", bundleId);
                request.Headers.Add("apns-push-type", "alert");
                request.Headers.Add("apns-priority", "10");
                request.Headers.Add("apns-expiration", "0");

                var payload = JsonSerializer.Serialize(new
                {
                    aps = new
                    {
                        alert = new { title, body },
                        sound = "default"
                    }
                });

                request.Content = new StringContent(
                    payload,
                    Encoding.UTF8,
                    "application/json");

                using var response = await Client.SendAsync(request);

                if (response.IsSuccessStatusCode)
                {
                    return (true, false, string.Empty);
                }

                var reason = "APNs rejected notification.";

                try
                {
                    using var json = JsonDocument.Parse(
                        await response.Content.ReadAsStringAsync());

                    if (json.RootElement.TryGetProperty(
                        "reason", out var value))
                    {
                        reason = value.GetString() ?? reason;
                    }
                }
                catch (JsonException)
                {
                }

                var remove =
                    response.StatusCode == HttpStatusCode.Gone &&
                    reason == "Unregistered";

                return (
                    false,
                    remove,
                    $"APNs {(int)response.StatusCode}: {reason}");
            }
            catch (Exception ex)
            {
                return (
                    false,
                    false,
                    $"APNs delivery failed: {ex.GetType().Name}");
            }
        }
    }
}