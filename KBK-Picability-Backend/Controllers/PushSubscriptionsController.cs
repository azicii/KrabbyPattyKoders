using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Picability.Data;
using Picability.DTOs;
using Picability.Models;
using System.Security.Claims;
using Picability.Services;

namespace Picability.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class PushSubscriptionsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly PushNotificationService _pushNotificationService;

        public PushSubscriptionsController(
            ApplicationDbContext context,
            PushNotificationService pushNotificationService)
        {
            _context = context;
            _pushNotificationService = pushNotificationService;
        }

        private string? GetCurrentUserId()
        {
            return User.FindFirstValue(ClaimTypes.NameIdentifier);
        }

        [HttpPost]
        public async Task<IActionResult> SaveSubscription([FromBody] SavePushSubscriptionDto dto)
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            if (string.IsNullOrWhiteSpace(dto.Endpoint) ||
                !Uri.TryCreate(dto.Endpoint, UriKind.Absolute, out var webEndpoint) ||
                webEndpoint.Scheme != Uri.UriSchemeHttps ||
                string.IsNullOrWhiteSpace(dto.Keys.P256dh) ||
                string.IsNullOrWhiteSpace(dto.Keys.Auth))
            {
                return BadRequest(new { message = "Invalid push subscription." });
            }

            var existing = await _context.PushSubscriptions
                .FirstOrDefaultAsync(p => p.Endpoint == dto.Endpoint);

            if (existing == null)
            {
                _context.PushSubscriptions.Add(new PushSubscription
                {
                    UserId = userId,
                    Endpoint = dto.Endpoint,
                    P256dh = dto.Keys.P256dh,
                    Auth = dto.Keys.Auth,
                    CreatedAt = DateTime.UtcNow
                });
            }
            else
            {
                existing.UserId = userId;
                existing.P256dh = dto.Keys.P256dh;
                existing.Auth = dto.Keys.Auth;
                existing.LastUsedAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();

            return Ok(new { message = "Push subscription saved." });
        }

        // PICABILITY_NATIVE_REGISTRATION_V1

        public class NativeSubscriptionDto
        {
            public string DeviceToken { get; set; } = string.Empty;
            public bool Sandbox { get; set; }
        }

        [HttpPost("native")]
        public async Task<IActionResult> SaveNativeSubscription(
            [FromBody] NativeSubscriptionDto dto)
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var token = dto.DeviceToken?.Trim().ToLowerInvariant();

            if (string.IsNullOrWhiteSpace(token) ||
                token.Length > 512 ||
                token.Length % 2 != 0 ||
                !token.All(Uri.IsHexDigit))
            {
                return BadRequest(new
                {
                    message = "Invalid native device token."
                });
            }

            var environment = dto.Sandbox
                ? "sandbox"
                : "production";

            var endpoint = $"apns:{environment}:{token}";

            var existing = await _context.PushSubscriptions
                .FirstOrDefaultAsync(p => p.Endpoint == endpoint);

            if (existing == null)
            {
                _context.PushSubscriptions.Add(new PushSubscription
                {
                    UserId = userId,
                    Endpoint = endpoint,
                    P256dh = "native",
                    Auth = "native",
                    CreatedAt = DateTime.UtcNow
                });
            }
            else
            {
                existing.UserId = userId;
                existing.LastUsedAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Native notification registration saved."
            });
        }

        // PICABILITY_FCM_REGISTRATION_V1
        public class AndroidSubscriptionDto
        {
            public string DeviceToken { get; set; } = string.Empty;
        }

        [HttpPost("android")]
        public async Task<IActionResult> SaveAndroidSubscription(
            [FromBody] AndroidSubscriptionDto dto)
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var token = dto.DeviceToken?.Trim();

            if (string.IsNullOrWhiteSpace(token) ||
                token.Length > 512 ||
                token.Any(c => char.IsWhiteSpace(c) || char.IsControl(c)))
            {
                return BadRequest(new
                {
                    message = "Invalid Android device token."
                });
            }

            var endpoint = $"fcm:{token}";

            var existing = await _context.PushSubscriptions
                .FirstOrDefaultAsync(p => p.Endpoint == endpoint);

            if (existing == null)
            {
                _context.PushSubscriptions.Add(new PushSubscription
                {
                    UserId = userId,
                    Endpoint = endpoint,
                    P256dh = "native",
                    Auth = "native",
                    CreatedAt = DateTime.UtcNow
                });
            }
            else
            {
                existing.UserId = userId;
                existing.LastUsedAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Android notification registration saved."
            });
        }

        // PICABILITY_ANDROID_REFRESH_V1
        public class AndroidRefreshDto
        {
            public string PreviousEndpoint { get; set; } = string.Empty;
            public string DeviceToken { get; set; } = string.Empty;
        }

        [HttpPost("android-refresh")]
        public async Task<IActionResult> RefreshAndroidSubscription(
            [FromBody] AndroidRefreshDto dto)
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var previous = dto.PreviousEndpoint;
            var token = dto.DeviceToken;

            if (string.IsNullOrWhiteSpace(previous) ||
                !previous.StartsWith("fcm:", StringComparison.Ordinal) ||
                previous.Length <= 4 ||
                previous.Length > 516 ||
                string.IsNullOrWhiteSpace(token) ||
                token.Length > 512 ||
                token.Any(c => char.IsWhiteSpace(c) || char.IsControl(c)))
            {
                return BadRequest();
            }

            var endpoint = $"fcm:{token}";
            var now = DateTime.UtcNow;

            var updated = await _context.PushSubscriptions
                .Where(p =>
                    p.UserId == userId &&
                    p.Endpoint == previous &&
                    !_context.PushSubscriptions.Any(other =>
                        other.Endpoint == endpoint &&
                        other.Id != p.Id))
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(p => p.Endpoint, endpoint)
                    .SetProperty(p => p.LastUsedAt, (DateTime?)now));

            if (updated == 0)
                return Conflict(new
                {
                    message = "Existing Android registration unavailable."
                });

            return Ok();
        }

        // PICABILITY_DEVICE_LOGOUT_CLEANUP_V1
        public class RemoveDeviceDto
        {
            public string Endpoint { get; set; } = string.Empty;
        }

        [HttpPost("remove-device")]
        public async Task<IActionResult> RemoveDevice(
            [FromBody] RemoveDeviceDto dto)
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            if (string.IsNullOrWhiteSpace(dto.Endpoint))
                return BadRequest();

            await _context.PushSubscriptions
                .Where(p =>
                    p.UserId == userId &&
                    p.Endpoint == dto.Endpoint)
                .ExecuteDeleteAsync();

            return Ok();
        }

        [HttpDelete("mine")]
        public async Task<IActionResult> DisableMyNotifications()
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var removed = await _context.PushSubscriptions
                .Where(p => p.UserId == userId)
                .ExecuteDeleteAsync();

            return Ok(new
            {
                message = "Notifications disabled.",
                removed
            });
        }

        [HttpGet("mine")]
        public async Task<IActionResult> GetMySubscriptions()
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var subscriptions = await _context.PushSubscriptions
                .Where(p => p.UserId == userId)
                .Select(p => new
                {
                    p.Id,
                    p.Endpoint,
                    p.CreatedAt,
                    p.LastUsedAt
                })
                .ToListAsync();

            return Ok(subscriptions);
        }

        [HttpPost("test")]
        public async Task<IActionResult> SendTestPush()
        {
            var userId = GetCurrentUserId();

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var result = await _pushNotificationService.NotifyPartnerCheckedInAsync(
                userId,
                "Picability",
                "Test Streak",
                1,       // Current check-in number
                3,       // Required check-ins
                1,       // Cycle length
                "Week",  // Cycle unit
                false,   // Sent message
                false    // Sent photo
            );

            return Ok(result);
        }
    }
}