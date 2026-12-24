using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Models;
using SecretSanta.Api.Services;

namespace SecretSanta.Api.Controllers;

[ApiController, Authorize, Route("api/participants")]
public sealed class ParticipantsController(SantaService service) : ControllerBase
{
    [HttpGet]
    public async Task<ParticipantDto[]> List(Guid? gameId, string? search, string sort = "displayName")
    {
        var q = service.VisibleParticipants.AsNoTracking();
        if (gameId.HasValue) q = q.Where(p => p.GameId == gameId);
        if (!string.IsNullOrWhiteSpace(search)) q = q.Where(p => p.DisplayName.Contains(search));
        q = sort switch { "displayName" => q.OrderBy(p => p.DisplayName), "-displayName" => q.OrderByDescending(p => p.DisplayName),
            _ => throw new RuleException(400, "Недопустимая сортировка.") };
        return (await q.ToArrayAsync()).Select(Dto.Of).ToArray();
    }
    [HttpGet("{id:guid}")] public async Task<ParticipantDto> Get(Guid id) => Dto.Of(await service.GetParticipant(id));
    [HttpPost, Authorize(Roles = "Admin")] public async Task<ActionResult<ParticipantDto>> Create(ParticipantRequest r)
    {
        var p = await service.CreateParticipant(r); return CreatedAtAction(nameof(Get), new { id = p.Id }, p);
    }
    [HttpPut("{id:guid}"), Authorize(Roles = "Admin")] public Task<ParticipantDto> Update(Guid id, RenameRequest r) => service.Rename(id, r);
    [HttpDelete("{id:guid}"), Authorize(Roles = "Admin")] public async Task<IActionResult> Delete(Guid id) { await service.DeleteParticipant(id); return NoContent(); }
}
