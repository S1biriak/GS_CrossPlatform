using System.ComponentModel.DataAnnotations;
using SecretSanta.Api.Models;

namespace SecretSanta.Api.DTOs;

public sealed record LoginRequest([Required, StringLength(80)] string Login, [Required, StringLength(128)] string Password);
public sealed record AccountRequest([Required, StringLength(80, MinimumLength = 3)] string Login,
    [Required, StringLength(128, MinimumLength = 12)] string Password);
public sealed record GameRequest([Required, StringLength(120)] string Title, [StringLength(2000)] string? Description,
    decimal Budget, DateOnly ExchangeDate, long? Version);
public sealed record ParticipantRequest(Guid GameId, Guid UserAccountId, [Required, StringLength(100)] string DisplayName);
public sealed record RenameRequest([Required, StringLength(100)] string DisplayName);
public sealed record WishRequest(Guid ParticipantId, [Required, StringLength(120)] string Title,
    [StringLength(2000)] string? Description, [StringLength(2048)] string? Link, decimal? EstimatedPrice);
public sealed record GameDto(Guid Id, string Title, string Description, decimal Budget, DateOnly ExchangeDate, GameStatus Status, DateTime CreatedAt, long Version);
public sealed record ParticipantDto(Guid Id, Guid GameId, Guid UserAccountId, string DisplayName);
public sealed record WishDto(Guid Id, Guid ParticipantId, string Title, string Description, string? Link, decimal? EstimatedPrice);
public sealed record AccountDto(Guid Id, string Login, string Role);
public sealed record GameReport(Guid Id, string Title, GameStatus Status, decimal Budget, DateOnly ExchangeDate,
    int ParticipantCount, int WishCount, int ParticipantsWithWishes);
public sealed record ReadinessReport(Guid GameId, int ParticipantCount, int ParticipantsWithWishes, int ParticipantsWithoutWishes,
    bool CanDraw, string[]? NamesWithoutWishes);
public sealed record BudgetReport(Guid GameId, decimal Budget, int KnownPriceCount, int UnknownPriceCount,
    decimal? Minimum, decimal? Maximum, decimal? Average, int OverBudgetCount);
public sealed record RecipientDto(Guid GameId, string GameTitle, decimal Budget, DateOnly ExchangeDate, ParticipantDto Recipient, WishDto[] Wishes);
public static class Dto
{
    public static GameDto Of(Game g) => new(g.Id, g.Title, g.Description, g.BudgetCents / 100m, g.ExchangeDate, g.Status, g.CreatedAt, g.Version);
    public static ParticipantDto Of(Participant p) => new(p.Id, p.GameId, p.UserAccountId, p.DisplayName);
    public static WishDto Of(Wish w) => new(w.Id, w.ParticipantId, w.Title, w.Description, w.Link, w.EstimatedPriceCents / 100m);
}
