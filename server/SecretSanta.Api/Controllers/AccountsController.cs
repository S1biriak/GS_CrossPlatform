using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.Auth;
using SecretSanta.Api.Data;
using SecretSanta.Api.DTOs;

namespace SecretSanta.Api.Controllers;

[ApiController, Authorize(Roles = "Admin"), Route("api/accounts")]
public sealed class AccountsController(SantaDb db, AccountService accounts) : ControllerBase
{
    [HttpGet] public Task<AccountDto[]> List(string? search) => db.Accounts.AsNoTracking()
        .Where(a => search == null || a.Login.Contains(search)).OrderBy(a => a.Login).Select(a => new AccountDto(a.Id, a.Login, a.Role)).ToArrayAsync();
    [HttpPost] public async Task<ActionResult<AccountDto>> Create(AccountRequest r)
    {
        var a = await accounts.Create(r.Login, r.Password); return StatusCode(201, new AccountDto(a.Id, a.Login, a.Role));
    }
}
