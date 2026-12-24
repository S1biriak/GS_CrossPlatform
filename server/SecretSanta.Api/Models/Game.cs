using System.Security.Cryptography;

namespace SecretSanta.Api.Models;

public sealed class Game
{
    private Game() { }
    public Game(string title, string? description, decimal budget, DateOnly exchangeDate)
    {
        Id = Guid.NewGuid(); CreatedAt = DateTime.UtcNow;
        UpdateDetails(title, description, budget, exchangeDate);
    }
    public Guid Id { get; private set; }
    public string Title { get; private set; } = "";
    public string Description { get; private set; } = "";
    public long BudgetCents { get; private set; }
    public DateOnly ExchangeDate { get; private set; }
    public GameStatus Status { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public long Version { get; private set; }
    public List<Participant> Participants { get; private set; } = [];

    public void EnsureRegistration()
    {
        if (Status != GameStatus.Registration) throw new RuleException(409, "Игра зафиксирована после жеребьёвки.");
    }
    public void Touch() => Version++;
    public void UpdateDetails(string title, string? description, decimal budget, DateOnly exchangeDate)
    {
        EnsureRegistration();
        if (exchangeDate == default) throw new RuleException(400, "Укажите дату обмена.", "exchangeDate");
        Title = Rules.Text(title, "title", 120); Description = Rules.Description(description);
        ChangeBudget(budget); ExchangeDate = exchangeDate;
    }
    public void ChangeBudget(decimal budget) { EnsureRegistration(); BudgetCents = Rules.Cents(budget, true); }
    public void Draw(IReadOnlyList<Participant> participants)
    {
        EnsureRegistration();
        if (participants.Count < 3) throw new RuleException(409, "Для жеребьёвки нужны минимум три участника.");
        if (participants.Any(p => p.GameId != Id) || participants.Select(p => p.Id).Distinct().Count() != participants.Count
            || participants.Select(p => p.UserAccountId).Distinct().Count() != participants.Count)
            throw new RuleException(409, "Некорректный состав игры.");
        var indices = Enumerable.Range(0, participants.Count).ToArray();
        var success = false;
        // Rejection sampling preserves mutual pairs and samples all derangements.
        for (var attempt = 0; attempt < 256; attempt++)
        {
            for (var i = indices.Length - 1; i > 0; i--)
            {
                var j = RandomNumberGenerator.GetInt32(i + 1);
                (indices[i], indices[j]) = (indices[j], indices[i]);
            }
            if (indices.Where((x, i) => x == i).Any()) continue;
            success = true; break;
        }
        if (!success) throw new RuleException(409, "Не удалось получить распределение. Повторите запрос.");
        if (participants.Any(p => p.RecipientParticipantId != null)) throw new RuleException(409, "Назначения уже существуют.");
        for (var i = 0; i < participants.Count; i++) participants[i].AssignRecipient(this, participants[indices[i]]);
        Status = GameStatus.Drawn; Touch();
    }
    public void Complete()
    {
        if (Status != GameStatus.Drawn) throw new RuleException(409, "Завершить можно только разыгранную игру.");
        Status = GameStatus.Completed; Touch();
    }
}
