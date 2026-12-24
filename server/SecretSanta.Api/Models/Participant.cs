namespace SecretSanta.Api.Models;

public sealed class Participant
{
    private Participant() { }
    public Participant(Game game, Guid userAccountId, string displayName)
    {
        game.EnsureRegistration(); Id = Guid.NewGuid(); GameId = game.Id; UserAccountId = userAccountId;
        Rename(game, displayName);
    }
    public Guid Id { get; private set; }
    public Guid GameId { get; private set; }
    public Guid UserAccountId { get; private set; }
    public string DisplayName { get; private set; } = "";
    public Guid? RecipientParticipantId { get; private set; }
    public Game Game { get; private set; } = null!;
    public List<Wish> Wishes { get; private set; } = [];
    public void Rename(Game game, string name)
    {
        EnsureEditable(game); DisplayName = Rules.Text(name, "displayName", 100);
    }
    public void EnsureEditable(Game game)
    {
        if (GameId != game.Id) throw new RuleException(409, "Участник из другой игры.");
        game.EnsureRegistration();
    }
    public void AssignRecipient(Game game, Participant recipient)
    {
        EnsureEditable(game);
        if (RecipientParticipantId != null || recipient.Id == Id || recipient.GameId != GameId)
            throw new RuleException(409, "Недопустимый получатель или повторное назначение.");
        RecipientParticipantId = recipient.Id;
    }
}
