using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Picability.Data;
using System.Security.Claims;

namespace Picability.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/notification-preferences")]
    public class NotificationPreferencesController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public NotificationPreferencesController(
            ApplicationDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        public async Task<IActionResult> GetPreferences()
        {
            var userId = User.FindFirstValue(
                ClaimTypes.NameIdentifier);

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var user = await _db.Users
                .AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => new
                {
                    u.NotificationPromptShownAtUtc
                })
                .SingleOrDefaultAsync();

            if (user == null)
                return Unauthorized();

            var enabled = await _db.PushSubscriptions
                .AnyAsync(p => p.UserId == userId);

            Response.Headers["Cache-Control"] = "no-store";

            return Ok(new
            {
                promptShown =
                    user.NotificationPromptShownAtUtc.HasValue,
                notificationsEnabled = enabled
            });
        }

        [HttpPost("claim-prompt")]
        public async Task<IActionResult> ClaimPrompt()
        {
            var userId = User.FindFirstValue(
                ClaimTypes.NameIdentifier);

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var now = DateTime.UtcNow;

            var updated = await _db.Users
                .Where(u =>
                    u.Id == userId &&
                    u.NotificationPromptShownAtUtc == null)
                .ExecuteUpdateAsync(setters =>
                    setters.SetProperty(
                        u => u.NotificationPromptShownAtUtc,
                        (DateTime?)now));

            Response.Headers["Cache-Control"] = "no-store";

            return Ok(new
            {
                showPrompt = updated == 1
            });
        }
    }
}