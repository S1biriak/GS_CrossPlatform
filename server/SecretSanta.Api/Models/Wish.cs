namespace SecretSanta.Api.Models;

public sealed class Wish
{
    private Wish() { }
    public Wish(Game game, Participant participant, string title, string? description, string? link, decimal? estimatedPrice)
    {
        participant.EnsureEditable(game); Id = Guid.NewGuid(); ParticipantId = participant.Id; Participant = participant;
        UpdateDetails(game, title, description, link, estimatedPrice);
    }
    public Guid Id { get; private set; }
    public Guid ParticipantId { get; private set; }
    public string Title { get; private set; } = "";
    public string Description { get; private set; } = "";
    public string? Link { get; private set; }
    public long? EstimatedPriceCents { get; private set; }
    public Participant Participant { get; private set; } = null!;
    public void UpdateDetails(Game game, string title, string? description, string? link, decimal? estimatedPrice)
    {
        Participant.EnsureEditable(game);
        Title = Rules.Text(title, "title", 120); Description = Rules.Description(description);
        if (!string.IsNullOrWhiteSpace(link) && (link.Length > 2048 || !Uri.TryCreate(link, UriKind.Absolute, out var uri)
            || (uri.Scheme != "http" && uri.Scheme != "https"))) throw new RuleException(400, "Ссылка должна быть абсолютным HTTP(S) адресом.", "link");
        Link = string.IsNullOrWhiteSpace(link) ? null : link.Trim(); ChangeEstimatedPrice(game, estimatedPrice);
    }
    public void ChangeEstimatedPrice(Game game, decimal? price)
    {
        Participant.EnsureEditable(game); EstimatedPriceCents = price.HasValue ? Rules.Cents(price.Value) : null;
    }
    public bool FitsBudget(Game game) => EstimatedPriceCents.HasValue && EstimatedPriceCents <= game.BudgetCents;
    public void EnsureEditable(Game game) => Participant.EnsureEditable(game);
}
