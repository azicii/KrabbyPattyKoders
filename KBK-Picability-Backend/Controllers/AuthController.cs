using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Picability.Models;
using Picability.DTOs;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace Picability.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly UserManager<ApplicationUser> _userManager;
        // 1. We need SignInManager to handle the actual password check
        private readonly SignInManager<ApplicationUser> _signInManager;

        private readonly IConfiguration _configuration;

        private string GenerateJwtToken(ApplicationUser user, bool suspensionOnly = false)
        {
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id),
                new Claim(ClaimTypes.Name, user.UserName ?? ""),
                new Claim(ClaimTypes.Email, user.Email ?? ""),
                new Claim("picability_scope", suspensionOnly ? "suspension_status" : "full")
            };

            var key = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(_configuration["Jwt:Key"]!)
            );

            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer: _configuration["Jwt:Issuer"],
                audience: _configuration["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddDays(7),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        public AuthController(
                    UserManager<ApplicationUser> userManager,
                    SignInManager<ApplicationUser> signInManager,
                    IConfiguration configuration)
        {
            _userManager = userManager;
            _signInManager = signInManager;
            _configuration = configuration;
        }

        // PICABILITY_ACCOUNT_STATUS_V1
        [Microsoft.AspNetCore.Authorization.Authorize]
        [HttpGet("account-status")]
        public async Task<IActionResult> GetAccountStatus()
        {
            Response.Headers["Cache-Control"] = "no-store";

            var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (string.IsNullOrEmpty(userId))
                return Unauthorized();

            var user = await _userManager.FindByIdAsync(userId);

            if (user == null)
                return Unauthorized();

            var suspended = await _userManager.IsLockedOutAsync(user);

            return Ok(new
            {
                suspended,
                suspensionEndsAt = suspended
                    ? await _userManager.GetLockoutEndDateAsync(user)
                    : null,
                serverTimeUtc = DateTimeOffset.UtcNow,
                requiresLogin =
                    User.FindFirst("picability_scope")?.Value
                        == "suspension_status"
            });
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register(
    RegisterDto model)
        {
            var username =
                model.Username?.Trim();

            var email =
                model.Email?.Trim();
            // PICABILITY_SERVER_LEGAL_CONSENT_V1
            const string currentTermsVersion = "2026-11-24";

            if (!model.AcceptedTerms ||
                model.TermsVersion != currentTermsVersion)
            {
                return BadRequest(new
                {
                    message = "You must agree to the current Terms of Service and acknowledge the Privacy Policy."
                });
            }
            // Validate age without storing date of birth.
            if (!model.DateOfBirth.HasValue)
            {
                return BadRequest(new {
                    message = "Date of birth is required."
                });
            }

            var dateOfBirth = model.DateOfBirth.Value;
            var today = DateOnly.FromDateTime(DateTime.UtcNow);

            if (dateOfBirth > today ||
                dateOfBirth < today.AddYears(-120))
            {
                return BadRequest(new {
                    message = "Please enter a valid date of birth."
                });
            }

            if (dateOfBirth > today.AddYears(-13))
            {
                return BadRequest(new {
                    message = "You must be at least 13 years old to create a Picability account."
                });
            }

            if (string.IsNullOrWhiteSpace(username))
            {
                return BadRequest(new
                {
                    message =
                        "Username is required."
                });
            }

            if (string.IsNullOrWhiteSpace(email))
            {
                return BadRequest(new
                {
                    message =
                        "Email is required."
                });
            }


            // PICABILITY_CONTENT_FILTER_V1
            if (Picability.Services.ContentModerationService.ContainsProhibitedContent(username))
            {
                return BadRequest(new
                {
                    message = "Your username contains prohibited language. Please choose another username."
                });
            }

            var user = new ApplicationUser
            {
                UserName = username,
                Email = email,
                UserNameDisplay = username,
                AcceptedTermsVersion = currentTermsVersion,
                TermsAcceptedAtUtc = DateTime.UtcNow};

            var result =
                await _userManager.CreateAsync(
                    user,
                    model.Password
                );

            if (!result.Succeeded)
            {
                return BadRequest(
                    result.Errors
                );
            }

            return Ok(new
            {
                message =
                    "User registered successfully",

                id =
                    user.Id,

                userName =
                    user.UserName,

                email =
                    user.Email,

                token =
                    GenerateJwtToken(user),

                isNewAccount =
                    true
            });
        }

        // LOGIN METHOD
        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginDto model)
        {
            // The Email field is now being used as "email OR username"
            var loginInput = model.Email?.Trim();

            if (string.IsNullOrWhiteSpace(loginInput))
            {
                return BadRequest(new { message = "Email or username is required" });
            }

            // First try email login
            var user = await _userManager.FindByEmailAsync(loginInput);

            // If no user was found by email, try username login
            if (user == null)
            {
                user = await _userManager.FindByNameAsync(loginInput);
            }

            if (user == null)
            {
                return Unauthorized(new { message = "Invalid email/username or password" });
            }

            // Check the password against the hashed version in the DB
            // PICABILITY_SUSPENDED_LOGIN_V1
            if (await _userManager.IsLockedOutAsync(user))
            {
                var passwordValid =
                    await _userManager.CheckPasswordAsync(
                        user,
                        model.Password
                    );

                if (!passwordValid)
                {
                    return Unauthorized(new
                    {
                        message = "Invalid email/username or password"
                    });
                }

                var suspensionEndsAt =
                    await _userManager.GetLockoutEndDateAsync(user);

                return StatusCode(403, new
                {
                    code = "ACCOUNT_SUSPENDED",
                    statusToken = GenerateJwtToken(user, true),
                    message = "Your account is temporarily suspended.",
                    suspensionEndsAt,
                    serverTimeUtc = DateTimeOffset.UtcNow
                });
            }

            var result = await _signInManager.CheckPasswordSignInAsync(user, model.Password, false);

            if (result.Succeeded)
            {
                return Ok(new
                {
                    message = "Login successful",
                    id = user.Id,
                    userName = user.UserName,
                    email = user.Email,
                    token = GenerateJwtToken(user)
                });
            }

            return Unauthorized(new { message = "Invalid email/username or password" });
        }
    }
}