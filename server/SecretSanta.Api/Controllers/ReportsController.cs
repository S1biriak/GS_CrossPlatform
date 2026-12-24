using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Services;

namespace SecretSanta.Api.Controllers;

[ApiController, Authorize, Route("api/reports/games")]
public sealed class ReportsController(SantaService service) : ControllerBase
{
    [HttpGet] public Task<GameReport[]> Games() => service.GameReports();
    [HttpGet("{id:guid}/readiness")] public Task<ReadinessReport> Readiness(Guid id) => service.Readiness(id);
    [HttpGet("{id:guid}/budget")] public Task<BudgetReport> Budget(Guid id) => service.Budget(id);
}
