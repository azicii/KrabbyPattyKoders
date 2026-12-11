using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Picability.Data;
using Picability.Models;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using Microsoft.OpenApi.Models;
using Picability.Services;

var builder = WebApplication.CreateBuilder(args);

// Add CORS Policy - Use a permissive policy for local development to fix the 403/Blocked error
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowPicabilityFrontend",
        policy =>
        {
            policy.WithOrigins(
             "https://picability.vercel.app",
             "http://localhost:5173",
             "https://localhost:5173",
             "capacitor://localhost",
             "https://localhost"
         )
         .AllowAnyMethod()
         .AllowAnyHeader();
        });
});

// Add database
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

// Add Identity
builder.Services.AddIdentity<ApplicationUser, IdentityRole>(options =>
{
    options.User.RequireUniqueEmail = true;

    options.User.AllowedUserNameCharacters =
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._@+";

    options.Password.RequiredLength = 8;
    options.Password.RequireUppercase = true;
    options.Password.RequireLowercase = true;
    options.Password.RequireDigit = true;
    options.Password.RequireNonAlphanumeric = true;
    options.Password.RequiredUniqueChars = 1;
})
    .AddEntityFrameworkStores<ApplicationDbContext>()
    .AddDefaultTokenProviders();

var jwtKey = builder.Configuration["Jwt:Key"];

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidAudience = builder.Configuration["Jwt:Audience"],
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey!))
    };

    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var id = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            var users = context.HttpContext.RequestServices.GetRequiredService<UserManager<ApplicationUser>>();

            if (string.IsNullOrEmpty(id))
            {
                context.Fail("Invalid account.");
                return;
            }

            var user = await users.FindByIdAsync(id);

            if (user == null)
            {
                context.Fail("Account no longer exists.");
                return;
            }

            // PICABILITY_SUSPENSION_SCOPE_V1
            var isStatusEndpoint =
                HttpMethods.IsGet(context.HttpContext.Request.Method) &&
                string.Equals(
                    context.HttpContext.Request.Path.Value,
                    "/api/auth/account-status",
                    StringComparison.OrdinalIgnoreCase
                );

            var suspensionOnly =
                context.Principal?.FindFirst("picability_scope")?.Value
                    == "suspension_status";

            if (suspensionOnly && !isStatusEndpoint)
            {
                context.Fail("Restricted suspension session.");
                return;
            }

            if (await users.IsLockedOutAsync(user) && !isStatusEndpoint)
            {
                context.Fail("Account is suspended.");
                return;
            }
        }
    };
});

builder.Services.AddScoped<PushNotificationService>();
builder.Services.AddScoped<StreakSocialAccessService>();
builder.Services.AddScoped<AutomaticStreakReminderService>();
builder.Services.AddHostedService<AutomaticStreakReminderWorker>();
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "KBK - Picability",
        Version = "v1"
    });

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Description = "Enter JWT token like: Bearer {token}",
        Name = "Authorization",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer"
    });

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

using (var scope =
    app.Services.CreateScope())
{
    var userManager =
        scope.ServiceProvider
            .GetRequiredService<
                UserManager<ApplicationUser>
            >();

    var streaky =
        await userManager.FindByIdAsync(
            StreakyIdentity.UserId
        );

    if (streaky == null)
    {
        streaky = new ApplicationUser
        {
            Id =
                StreakyIdentity.UserId,

            UserName =
                StreakyIdentity.UserName,

            NormalizedUserName =
                StreakyIdentity.UserName
                    .ToUpperInvariant(),

            UserNameDisplay =
                StreakyIdentity.UserName,

            Email =
                StreakyIdentity.Email,

            NormalizedEmail =
                StreakyIdentity.Email
                    .ToUpperInvariant(),

            EmailConfirmed =
                true
        };

        var result =
            await userManager.CreateAsync(
                streaky
            );

        if (!result.Succeeded)
        {
            var errors =
                string.Join(
                    "; ",
                    result.Errors.Select(
                        error =>
                            error.Description
                    )
                );

            throw new InvalidOperationException(
                $"Could not create the Streaky system account: {errors}"
            );
        }
    }
}

//if (app.Environment.IsDevelopment())
//{
//    app.UseSwagger();
//    app.UseSwaggerUI();
//}
app.UseSwagger();
app.UseSwaggerUI();

app.UseRouting();

app.UseCors("AllowPicabilityFrontend");

// Commenting out HttpsRedirection for easier local dev 
// app.UseHttpsRedirection();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// PICABILITY_HEALTH_ENDPOINT_V1
app.MapGet("/api/health", (HttpContext context) =>
{
    context.Response.Headers["Cache-Control"] = "no-store";

    return Results.Ok(new
    {
        status = "healthy"
    });
}).AllowAnonymous();

app.Run();
