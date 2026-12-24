using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SecretSanta.Api.Data;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Models;

namespace SecretSanta.Api.Auth;

public sealed class AccountService(SantaDb db, IConfiguration config, PasswordHasher<UserAccount> hasher)
{
    public static string Normalize(string login) => login.Trim().ToUpperInvariant();
    public async Task<UserAccount> Create(string login, string password, string role = "User")
    {
        login = Rules.Text(login, "login", 80);
        if (!Regex.IsMatch(login, "^[A-Za-z0-9_.-]{3,80}$")) throw new RuleException(400, "Логин: 3-80 латинских букв, цифр, _, . или -.", "login");
        if (password.Length < 12 || password.Length > 128 || string.IsNullOrWhiteSpace(password)) throw new RuleException(400, "Пароль: 12-128 символов.", "password");
        var normalized = Normalize(login);
        if (await db.Accounts.AnyAsync(a => a.NormalizedLogin == normalized)) throw new RuleException(409, "Логин занят.");
        var account = new UserAccount { Login = login, NormalizedLogin = normalized, Role = role };
        account.PasswordHash = hasher.HashPassword(account, password); db.Accounts.Add(account); await db.SaveChangesAsync(); return account;
    }
    public async Task<object> Login(LoginRequest r)
    {
        var name = Normalize(r.Login);
        var a = await db.Accounts.SingleOrDefaultAsync(a => a.NormalizedLogin == name);
        if (a == null || hasher.VerifyHashedPassword(a, a.PasswordHash, r.Password) == PasswordVerificationResult.Failed)
            throw new RuleException(401, "Неверный логин или пароль.");
        var expires = DateTime.UtcNow.AddMinutes(60);
        var token = new JwtSecurityToken(config["Jwt:Issuer"], config["Jwt:Audience"],
            [new(ClaimTypes.NameIdentifier, a.Id.ToString()), new(ClaimTypes.Name, a.Login), new(ClaimTypes.Role, a.Role)],
            expires: expires, signingCredentials: new(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Key"]!)), SecurityAlgorithms.HmacSha256));
        return new { accessToken = new JwtSecurityTokenHandler().WriteToken(token), expiresAt = expires, account = new AccountDto(a.Id, a.Login, a.Role) };
    }
}
