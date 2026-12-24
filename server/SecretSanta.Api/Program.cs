using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SecretSanta.Api.Auth;
using SecretSanta.Api.Data;
using SecretSanta.Api.Services;

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true).AddEnvironmentVariables().AddCommandLine(args);
builder.Services.AddDbContext<SantaDb>(o =>
{
    var connectionString = builder.Configuration.GetConnectionString("Santa") ?? $"Data Source={Path.Combine(AppContext.BaseDirectory, "data", "santa.db")};Default Timeout=5";
    var cs = new SqliteConnectionStringBuilder(connectionString) { ForeignKeys = true };
    if (cs.DataSource != ":memory:") Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(cs.DataSource))!);
    o.UseSqlite(cs.ToString());
});
builder.Services.AddControllers().AddJsonOptions(o =>
{
    o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.JsonSerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow;
});
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails(); builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddHttpContextAccessor(); builder.Services.AddScoped<CurrentUser>();
builder.Services.AddScoped<SantaService>(); builder.Services.AddScoped<AccountService>();
builder.Services.AddSingleton<PasswordHasher<UserAccount>>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true, ValidIssuer = builder.Configuration["Jwt:Issuer"],
        ValidateAudience = true, ValidAudience = builder.Configuration["Jwt:Audience"],
        ValidateLifetime = true, RequireExpirationTime = true, ValidateIssuerSigningKey = true,
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"]!)), ClockSkew = TimeSpan.Zero
    };
});
builder.Services.AddAuthorization(o => o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:4200"];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));
var app = builder.Build();
var key = app.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(key) || Encoding.UTF8.GetByteCount(key) < 32)
    throw new InvalidOperationException("Configure a private Jwt:Key of at least 32 UTF-8 bytes locally.");
if (string.IsNullOrWhiteSpace(app.Configuration["Jwt:Issuer"]) || string.IsNullOrWhiteSpace(app.Configuration["Jwt:Audience"]))
    throw new InvalidOperationException("Configure Jwt:Issuer and Jwt:Audience.");
app.UseExceptionHandler(); app.UseStatusCodePages(); app.UseCors(); app.UseAuthentication(); app.UseAuthorization();
app.MapControllers(); app.MapOpenApi().RequireAuthorization(new AuthorizeAttribute { Roles = "Admin" });
await Initializer.Run(app.Services, app.Configuration);
await app.RunAsync();

public partial class Program { }
