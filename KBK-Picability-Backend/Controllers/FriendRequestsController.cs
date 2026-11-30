using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Picability.Data;
using Picability.Models;
using Picability.DTOs;
using System.Security.Claims;
using Picability.Services;

namespace Picability.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class FriendRequestsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<FriendRequestsController> _logger;
        private readonly PushNotificationService _pushNotificationService;

        public FriendRequestsController(
            ApplicationDbContext context,
            PushNotificationService pushNotificationService,
            ILogger<FriendRequestsController> logger)
        {
            _context = context;
            _logger = logger;
            _pushNotificationService = pushNotificationService;
        }

        private string? GetCurrentUserId()
        {
            return User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        }

        [HttpPost]
        public async Task<IActionResult> SendFriendRequest(CreateFriendRequestDto dto)
        {
            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
                return Unauthorized();

            if (currentUserId == dto.ReceiverId)
                return BadRequest("You cannot send a friend request to yourself.");

            // BLOCK_CHECK_FRIEND_REQUEST
            bool blocked = await _context.UserBlocks.AnyAsync(b =>
                (b.BlockerId == currentUserId && b.BlockedUserId == dto.ReceiverId) ||
                (b.BlockerId == dto.ReceiverId && b.BlockedUserId == currentUserId));

            if (blocked)
                return NotFound(new { message = "User not found." });

            // PICABILITY_FRIEND_REQUEST_RELIABILITY_V1
            if (string.IsNullOrWhiteSpace(dto.ReceiverId))
                return BadRequest(new { message = "Invalid recipient." });

            bool recipientExists = await _context.Users.AnyAsync(
                u => u.Id == dto.ReceiverId);

            if (!recipientExists)
                return NotFound(new { message = "User not found." });

            var existingRequest = await _context.FriendRequests
                .AsNoTracking()
                .FirstOrDefaultAsync(fr =>
                    fr.SenderId == currentUserId &&
                    fr.ReceiverId == dto.ReceiverId &&
                    fr.Status == "Pending");

            if (existingRequest != null)
                return Ok(new
                {
                    existingRequest.Id,
                    existingRequest.SenderId,
                    existingRequest.ReceiverId,
                    existingRequest.Status,
                    existingRequest.CreatedAt
                });

            bool incomingPending = await _context.FriendRequests.AnyAsync(fr =>
                fr.SenderId == dto.ReceiverId &&
                fr.ReceiverId == currentUserId &&
                fr.Status == "Pending");

            if (incomingPending)
                return Conflict(new
                {
                    message = "This user already sent you a friend request. Accept it from your Friends page."
                });

            bool alreadyFriends = await _context.Friends.AnyAsync(f =>
                f.UserId == currentUserId &&
                f.FriendId == dto.ReceiverId);

            if (alreadyFriends)
                return BadRequest("Users are already friends.");

            var request = new FriendRequest
            {
                SenderId = currentUserId,
                ReceiverId = dto.ReceiverId,
                Status = "Pending"
            };

            _context.FriendRequests.Add(request);
            await _context.SaveChangesAsync();

            // A notification failure must not invalidate a saved request.
            try
            {
                var senderName = await _context.Users
                    .Where(u => u.Id == currentUserId)
                    .Select(u => u.UserName)
                    .FirstOrDefaultAsync();

                await _pushNotificationService.NotifyFriendRequestAsync(
                    dto.ReceiverId,
                    senderName ?? "Someone"
                );
            }
            catch (Exception ex)
            {
                _logger.LogWarning(
                    ex,
                    "Push notification failed for saved friend request {RequestId}",
                    request.Id);
            }

            // Return scalar fields rather than an EF navigation graph.
            return Ok(new
            {
                request.Id,
                request.SenderId,
                request.ReceiverId,
                request.Status,
                request.CreatedAt
            });
        }

        [HttpGet]
        public async Task<IActionResult> GetMine()
        {
            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
                return Unauthorized();

            var requests = await _context.FriendRequests
                .Where(fr =>
                    (fr.SenderId == currentUserId || fr.ReceiverId == currentUserId) &&
                    !_context.UserBlocks.Any(b =>
                        (b.BlockerId == currentUserId &&
                         (b.BlockedUserId == fr.SenderId || b.BlockedUserId == fr.ReceiverId)) ||
                        (b.BlockedUserId == currentUserId &&
                         (b.BlockerId == fr.SenderId || b.BlockerId == fr.ReceiverId))))
                .Select(fr => new
                {
                    fr.Id,
                    fr.SenderId,
                    fr.ReceiverId,
                    fr.Status,
                    fr.CreatedAt
                })
                .ToListAsync();

            return Ok(requests);
        }
    }
}