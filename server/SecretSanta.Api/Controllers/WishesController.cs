using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Models;
using SecretSanta.Api.Services;

namespace SecretSanta.Api.Controllers;

[ApiController, Authorize, Route("api/wishes")]
public sealed class WishesController(SantaService service) : ControllerBase
{
    [HttpGet]
    public async Task<WishDto[]> List(Guid? gameId, Guid? participantId, string? search, string sort = "title")
    {
        var q = service.VisibleWishes.AsNoTracking();
        if (gameId.HasValue) q = q.Where(w => w.Participant.GameId == gameId);
        if (participantId.HasValue) q = q.Where(w => w.ParticipantId == participantId);
        if (!string.IsNullOrWhiteSpace(search)) q = q.Where(w => w.Title.Contains(search) || w.Description.Contains(search));
        q = sort switch { "title" => q.OrderBy(w => w.Title), "-title" => q.OrderByDescending(w => w.Title),
            "estimatedPrice" => q.OrderBy(w => w.EstimatedPriceCents), "-estimatedPrice" => q.OrderByDescending(w => w.EstimatedPriceCents),
            _ => throw new RuleException(400, "Недопустимая сортировка.") };
        return (await q.ToArrayAsync()).Select(Dto.Of).ToArray();
    }
    [HttpGet("{id:guid}")] public async Task<WishDto> Get(Guid id) => Dto.Of(await service.GetWish(id));
    [HttpPost, Authorize(Roles = "Admin")] public async Task<ActionResult<WishDto>> Create(WishRequest r)
    {
        var w = await service.CreateWish(r); return CreatedAtAction(nameof(Get), new { id = w.Id }, w);
    }
    [HttpPut("{id:guid}"), Authorize(Roles = "Admin")] public Task<WishDto> Update(Guid id, WishRequest r) => service.UpdateWish(id, r);
    [HttpDelete("{id:guid}"), Authorize(Roles = "Admin")] public async Task<IActionResult> Delete(Guid id) { await service.DeleteWish(id); return NoContent(); }
}
