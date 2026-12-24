using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Models;
using SecretSanta.Api.Services;

namespace SecretSanta.Api.Controllers;

[ApiController, Authorize, Route("api/games")]
public sealed class GamesController(SantaService service) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<GameDto[]>> List(string? search, GameStatus? status, string sort = "title")
    {
        var q = service.VisibleGames.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search)) q = q.Where(g => g.Title.Contains(search) || g.Description.Contains(search));
        if (status.HasValue) q = q.Where(g => g.Status == status);
        q = sort switch { "title" => q.OrderBy(g => g.Title), "-title" => q.OrderByDescending(g => g.Title),
            "budget" => q.OrderBy(g => g.BudgetCents), "-budget" => q.OrderByDescending(g => g.BudgetCents),
            "exchangeDate" => q.OrderBy(g => g.ExchangeDate), "-exchangeDate" => q.OrderByDescending(g => g.ExchangeDate),
            _ => throw new RuleException(400, "Недопустимая сортировка.") };
        return (await q.ToArrayAsync()).Select(Dto.Of).ToArray();
    }
    [HttpGet("{id:guid}")] public async Task<GameDto> Get(Guid id) => Dto.Of(await service.GetGame(id));
    [HttpPost, Authorize(Roles = "Admin")]
    public async Task<ActionResult<GameDto>> Create(GameRequest r)
    {
        var g = await service.CreateGame(r); return CreatedAtAction(nameof(Get), new { id = g.Id }, g);
    }
    [HttpPut("{id:guid}"), Authorize(Roles = "Admin")] public Task<GameDto> Update(Guid id, GameRequest r) => service.UpdateGame(id, r);
    [HttpDelete("{id:guid}"), Authorize(Roles = "Admin")] public async Task<IActionResult> Delete(Guid id) { await service.DeleteGame(id); return NoContent(); }
    [HttpPost("{id:guid}/draw"), Authorize(Roles = "Admin")] public Task<GameDto> Draw(Guid id) => service.Draw(id);
    [HttpPost("{id:guid}/complete"), Authorize(Roles = "Admin")] public Task<GameDto> Complete(Guid id) => service.Complete(id);
}
