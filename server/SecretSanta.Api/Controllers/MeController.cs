using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Services;

namespace SecretSanta.Api.Controllers;

[ApiController, Authorize, Route("api/me")]
public sealed class MeController(SantaService service, CurrentUser user) : ControllerBase
{
    [HttpGet] public AccountDto Me() => new(user.Id, User.FindFirstValue(ClaimTypes.Name)!, user.IsAdmin ? "Admin" : "User");
    [HttpGet("games/{id:guid}/recipient")] public Task<RecipientDto> Recipient(Guid id) => service.Recipient(id);
}
