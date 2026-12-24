using System.Data;
using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.Data;
using SecretSanta.Api.DTOs;
using SecretSanta.Api.Models;

namespace SecretSanta.Api.Services;

public sealed class SantaService(SantaDb db, CurrentUser user)
{
    public IQueryable<Game> VisibleGames => user.IsAdmin ? db.Games : db.Games.Where(g => g.Participants.Any(p => p.UserAccountId == user.Id));
    public IQueryable<Participant> VisibleParticipants => user.IsAdmin ? db.Participants : db.Participants.Where(p => p.UserAccountId == user.Id ||
        db.Participants.Any(me => me.UserAccountId == user.Id && me.GameId == p.GameId && me.Game.Status != GameStatus.Registration && me.RecipientParticipantId == p.Id));
    public IQueryable<Wish> VisibleWishes => db.Wishes.Where(w => VisibleParticipants.Select(p => p.Id).Contains(w.ParticipantId));

    public async Task<Game> GetGame(Guid id) => await VisibleGames.SingleOrDefaultAsync(g => g.Id == id) ?? throw Missing();
    public async Task<Participant> GetParticipant(Guid id) => await VisibleParticipants.SingleOrDefaultAsync(p => p.Id == id) ?? throw Missing();
    public async Task<Wish> GetWish(Guid id) => await VisibleWishes.SingleOrDefaultAsync(w => w.Id == id) ?? throw Missing();
    public static RuleException Missing() => new(404, "Запись не найдена.");

    // BEGIN IMMEDIATE serializes SQLite writers, including membership/wish changes and draw.
    // The version token additionally detects writes made using stale tracked entities.
    private async Task<T> Write<T>(Func<Task<T>> action)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var result = await action();
        await db.SaveChangesAsync(); await tx.CommitAsync(); return result;
    }
    public Task<GameDto> CreateGame(GameRequest r) => Write(async () =>
    {
        var g = new Game(r.Title, r.Description, r.Budget, r.ExchangeDate); db.Games.Add(g);
        await Task.CompletedTask; return Dto.Of(g);
    });
    public Task<GameDto> UpdateGame(Guid id, GameRequest r) => Write(async () =>
    {
        var g = await GetGame(id);
        if (r.Version is null) throw new RuleException(400, "Для обновления игры требуется version.");
        if (r.Version != g.Version) throw new RuleException(409, "Версия игры изменилась. Обновите данные.");
        g.UpdateDetails(r.Title, r.Description, r.Budget, r.ExchangeDate); g.Touch(); return Dto.Of(g);
    });
    public Task<bool> DeleteGame(Guid id) => Write(async () =>
    {
        var g = await GetGame(id); g.EnsureRegistration(); db.Games.Remove(g); return true;
    });
    public Task<GameDto> Draw(Guid id) => Write(async () =>
    {
        var g = await GetGame(id);
        var participants = await db.Participants.Where(p => p.GameId == id).ToListAsync();
        g.Draw(participants); return Dto.Of(g);
    });
    public Task<GameDto> Complete(Guid id) => Write(async () => { var g = await GetGame(id); g.Complete(); return Dto.Of(g); });
    public Task<ParticipantDto> CreateParticipant(ParticipantRequest r) => Write(async () =>
    {
        var g = await GetGame(r.GameId); g.EnsureRegistration();
        if (!await db.Accounts.AnyAsync(a => a.Id == r.UserAccountId)) throw Missing();
        if (await db.Participants.AnyAsync(p => p.GameId == r.GameId && p.UserAccountId == r.UserAccountId))
            throw new RuleException(409, "Аккаунт уже участвует в игре.");
        var p = new Participant(g, r.UserAccountId, r.DisplayName); db.Participants.Add(p); g.Touch(); return Dto.Of(p);
    });
    public Task<ParticipantDto> Rename(Guid id, RenameRequest r) => Write(async () =>
    {
        var p = await GetParticipant(id); var g = await GetGame(p.GameId); p.Rename(g, r.DisplayName); g.Touch(); return Dto.Of(p);
    });
    public Task<bool> DeleteParticipant(Guid id) => Write(async () =>
    {
        var p = await GetParticipant(id); var g = await GetGame(p.GameId); p.EnsureEditable(g); db.Participants.Remove(p); g.Touch(); return true;
    });
    public Task<WishDto> CreateWish(WishRequest r) => Write(async () =>
    {
        var p = await GetParticipant(r.ParticipantId); var g = await GetGame(p.GameId);
        var w = new Wish(g, p, r.Title, r.Description, r.Link, r.EstimatedPrice); db.Wishes.Add(w); g.Touch(); return Dto.Of(w);
    });
    public Task<WishDto> UpdateWish(Guid id, WishRequest r) => Write(async () =>
    {
        var w = await db.Wishes.Include(w => w.Participant).SingleOrDefaultAsync(w => w.Id == id) ?? throw Missing();
        if (w.ParticipantId != r.ParticipantId) throw new RuleException(409, "Перенос пожелания запрещён.");
        var g = await GetGame(w.Participant.GameId); w.UpdateDetails(g, r.Title, r.Description, r.Link, r.EstimatedPrice); g.Touch(); return Dto.Of(w);
    });
    public Task<bool> DeleteWish(Guid id) => Write(async () =>
    {
        var w = await db.Wishes.Include(w => w.Participant).SingleOrDefaultAsync(w => w.Id == id) ?? throw Missing();
        var g = await GetGame(w.Participant.GameId); w.EnsureEditable(g); db.Wishes.Remove(w); g.Touch(); return true;
    });

    public async Task<GameReport[]> GameReports()
    {
        return await VisibleGames.OrderBy(g => g.Title).Select(g => new GameReport(g.Id, g.Title, g.Status,
            g.BudgetCents / 100m, g.ExchangeDate, g.Participants.Count, g.Participants.SelectMany(p => p.Wishes).Count(),
            g.Participants.Count(p => p.Wishes.Any()))).ToArrayAsync();
    }
    public async Task<ReadinessReport> Readiness(Guid id)
    {
        var g = await GetGame(id);
        var rows = await (from p in db.Participants where p.GameId == id
                          join w in db.Wishes on p.Id equals w.ParticipantId into wishes
                          select new { p.Id, p.DisplayName, HasWishes = wishes.Any() }).ToArrayAsync();
        var filled = rows.Count(p => p.HasWishes);
        return new(id, rows.Length, filled, rows.Length - filled, g.Status == GameStatus.Registration && rows.Length >= 3,
            user.IsAdmin ? rows.Where(p => !p.HasWishes).Select(p => p.DisplayName).Order().ToArray() : null);
    }
    public async Task<BudgetReport> Budget(Guid id)
    {
        var g = await GetGame(id);
        var cents = await (from game in VisibleGames where game.Id == id
                           join p in db.Participants on game.Id equals p.GameId
                           join w in db.Wishes on p.Id equals w.ParticipantId
                           select w.EstimatedPriceCents).ToArrayAsync();
        // Aggregate exact decimals after the scoped SQLite join; unknown is never zero.
        var prices = cents.Where(x => x.HasValue).Select(x => x!.Value / 100m).ToArray();
        return new(id, g.BudgetCents / 100m, prices.Length, cents.Length - prices.Length,
            prices.Length == 0 ? null : prices.Min(), prices.Length == 0 ? null : prices.Max(),
            prices.Length == 0 ? null : prices.Average(), prices.Count(x => x > g.BudgetCents / 100m));
    }
    public async Task<RecipientDto> Recipient(Guid id)
    {
        var g = await GetGame(id);
        var recipient = await (from me in db.Participants where me.UserAccountId == user.Id && me.GameId == id
                               join other in db.Participants on me.RecipientParticipantId equals (Guid?)other.Id
                               where other.GameId == id && me.Game.Status != GameStatus.Registration
                               select other).SingleOrDefaultAsync();
        if (recipient is null)
        {
            if (!await db.Participants.AnyAsync(p => p.GameId == id && p.UserAccountId == user.Id)) throw Missing();
            throw new RuleException(409, "Жеребьёвка ещё не проведена.");
        }
        var wishes = await db.Wishes.Where(w => w.ParticipantId == recipient.Id).OrderBy(w => w.Title).ToArrayAsync();
        return new(id, g.Title, g.BudgetCents / 100m, g.ExchangeDate, Dto.Of(recipient), wishes.Select(Dto.Of).ToArray());
    }
}
