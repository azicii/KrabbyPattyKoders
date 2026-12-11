using FirebaseAdmin;
using FirebaseAdmin.Messaging;
using Google.Apis.Auth.OAuth2;

namespace Picability.Services
{
    public static class FcmNotificationService
    {
        private static readonly object Sync = new();
        private static FirebaseApp? _app;

        private static FirebaseMessaging GetMessaging(
            IConfiguration configuration)
        {
            lock (Sync)
            {
                if (_app == null)
                {
                    var credentialsPath =
                        configuration["Firebase:CredentialsPath"] ??
                        "/etc/secrets/picability-fcm.json";

                    _app = FirebaseApp.Create(
                        new AppOptions
                        {
                            Credential = CredentialFactory.FromFile<ServiceAccountCredential>(
                                credentialsPath).ToGoogleCredential(),
                            ProjectId = "picability-88fca"
                        },
                        "PicabilityAndroid"
                    );
                }

                return FirebaseMessaging.GetMessaging(_app);
            }
        }

        public static async Task<(
            bool Sent,
            bool Remove,
            string Error)> SendAsync(
                IConfiguration configuration,
                string deviceToken,
                string title,
                string body,
                string url)
        {
            try
            {
                var messaging = GetMessaging(configuration);

                using var timeout = new CancellationTokenSource(
                    TimeSpan.FromSeconds(20));

                await messaging.SendAsync(
                    new Message
                    {
                        Token = deviceToken,
                        Notification = new Notification
                        {
                            Title = title,
                            Body = body
                        },
                        Data = new Dictionary<string, string>
                        {
                            ["url"] = url
                        }
                    },
                    timeout.Token
                );

                return (true, false, string.Empty);
            }
            catch (FirebaseMessagingException ex)
                when (ex.MessagingErrorCode ==
                    MessagingErrorCode.Unregistered)
            {
                return (false, true, "Expired Android registration.");
            }
            catch (FirebaseMessagingException ex)
            {
                return (
                    false,
                    false,
                    $"FCM delivery failed: {ex.MessagingErrorCode}"
                );
            }
            catch (OperationCanceledException)
            {
                return (false, false, "FCM delivery timed out.");
            }
            catch (Exception ex)
            {
                return (
                    false,
                    false,
                    $"FCM unavailable: {ex.GetType().Name}"
                );
            }
        }
    }
}
