using SecretSanta.Api.Models;
using Xunit;

namespace SecretSanta.Tests;

public sealed class ModelTests
{
    private static Game Game() => new("Обмен", null, 2000, new DateOnly(2027, 1, 1));
    [Theory]
    [InlineData(0)] [InlineData(1)] [InlineData(2)]
    public void TooFewParticipants(int count)
    {
        var g = Game(); var participants = Enumerable.Range(0, count).Select(i => new Participant(g, Guid.NewGuid(), $"User{i}")).ToArray();
        Assert.Throws<RuleException>(() => g.Draw(participants));
        Assert.Equal(GameStatus.Registration, g.Status); Assert.All(participants, p => Assert.Null(p.RecipientParticipantId));
    }
    [Theory]
    [InlineData(3)] [InlineData(4)] [InlineData(20)] [InlineData(100)]
    public void DrawMaintainsBijectionAndFreezesModel(int count)
    {
        for (var run = 0; run < 30; run++)
        {
            var g = Game(); var ps = Enumerable.Range(0, count).Select(i => new Participant(g, Guid.NewGuid(), $"User{i}")).ToArray();
            var wish = new Wish(g, ps[0], "Книга", "", "https://example.org", null);
            g.Draw(ps);
            Assert.All(ps, p => Assert.NotEqual(p.Id, p.RecipientParticipantId));
            Assert.Equal(count, ps.Select(p => p.RecipientParticipantId).Distinct().Count());
            Assert.All(ps, p => Assert.Contains(ps, x => x.Id == p.RecipientParticipantId));
            Assert.Throws<RuleException>(() => g.Draw(ps));
            Assert.Throws<RuleException>(() => ps[0].Rename(g, "New"));
            Assert.Throws<RuleException>(() => wish.ChangeEstimatedPrice(g, 1));
            Assert.Throws<RuleException>(() => g.ChangeBudget(3000));
            g.Complete(); Assert.Equal(GameStatus.Completed, g.Status); Assert.Throws<RuleException>(() => g.Complete());
        }
    }
    [Fact]
    public void ValidationAndAssignmentRules()
    {
        Assert.Throws<RuleException>(() => new Game(" ", "", 1, new DateOnly(2027, 1, 1)));
        var g = Game(); Assert.Throws<RuleException>(() => g.ChangeBudget(0)); Assert.Throws<RuleException>(() => g.ChangeBudget(1.001m));
        Assert.Throws<RuleException>(() => g.Complete());
        var p = new Participant(g, Guid.NewGuid(), "A"); var other = new Participant(g, Guid.NewGuid(), "B");
        var foreign = new Participant(Game(), Guid.NewGuid(), "C");
        Assert.Throws<RuleException>(() => p.AssignRecipient(g, p)); Assert.Throws<RuleException>(() => p.AssignRecipient(g, foreign));
        p.AssignRecipient(g, other); Assert.Throws<RuleException>(() => p.AssignRecipient(g, other));
        Assert.Throws<RuleException>(() => new Wish(g, p, " ", "", null, 1));
        Assert.Throws<RuleException>(() => new Wish(g, p, "Book", "", "javascript:alert(1)", 1));
        Assert.Throws<RuleException>(() => new Wish(g, p, "Book", "", null, -1));
        var wish = new Wish(g, p, "Book", "", null, 2000); Assert.True(wish.FitsBudget(g));
        wish.ChangeEstimatedPrice(g, 2000.01m); Assert.False(wish.FitsBudget(g));
        wish.ChangeEstimatedPrice(g, null); Assert.False(wish.FitsBudget(g));
    }
}
