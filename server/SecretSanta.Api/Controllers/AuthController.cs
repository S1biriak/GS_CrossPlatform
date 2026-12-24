using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SecretSanta.Api.Auth;
using SecretSanta.Api.DTOs;

namespace SecretSanta.Api.Controllers;

[ApiController, Route("api/auth")]
public sealed class AuthController(AccountService accounts) : ControllerBase
{
    [HttpPost("login"), AllowAnonymous] public Task<object> Login(LoginRequest r) => accounts.Login(r);
}
