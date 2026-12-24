using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SecretSanta.Api.Data;
using SecretSanta.Api.Models;
using Xunit;

namespace SecretSanta.Tests;

public sealed class IntegrityTests
{
    [Fact]
    public async Task SQLiteEnforcesCompositeForeignKeyUniquenessAndNoSelfAssignment()
    {
        using var f = new ApiFactory(); using var c = f.CreateClient();
        using var scope = f.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<SantaDb>();
        var admin = await db.Accounts.SingleAsync();
        var g = new Game("First", "", 1, new DateOnly(2027, 1, 1)); var other = new Game("Second", "", 1, new DateOnly(2027, 1, 1));
        db.Games.AddRange(g, other); var p = new Participant(g, admin.Id, "First"); var foreign = new Participant(other, admin.Id, "Foreign");
        db.Participants.AddRange(p, foreign); await db.SaveChangesAsync();
        var self = await Assert.ThrowsAsync<SqliteException>(() => db.Database.ExecuteSqlInterpolatedAsync($"UPDATE Participants SET RecipientParticipantId = {p.Id} WHERE Id = {p.Id}"));
        Assert.Equal(19, self.SqliteErrorCode);
        var cross = await Assert.ThrowsAsync<SqliteException>(() => db.Database.ExecuteSqlInterpolatedAsync($"UPDATE Participants SET RecipientParticipantId = {foreign.Id} WHERE Id = {p.Id}"));
        Assert.Equal(19, cross.SqliteErrorCode);
        db.Participants.Add(new Participant(g, admin.Id, "Duplicate"));
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync()); db.ChangeTracker.Clear();
        Assert.Null((await db.Participants.SingleAsync(x => x.Id == p.Id)).RecipientParticipantId);
    }

    [Fact]
    public async Task SQLiteRejectsDuplicateRecipientAndStaleVersion()
    {
        using var f = new ApiFactory(); using var c = f.CreateClient();
        using var scope = f.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<SantaDb>();
        var users = Enumerable.Range(0, 3).Select(i => new SecretSanta.Api.Auth.UserAccount { Login = $"integrity{i}", NormalizedLogin = $"INTEGRITY{i}", PasswordHash = "unused-in-test" }).ToArray();
        db.Accounts.AddRange(users); var g = new Game("Integrity", "", 1, new DateOnly(2027, 1, 1)); db.Games.Add(g);
        var ps = users.Select((a, i) => new Participant(g, a.Id, $"P{i}")).ToArray(); db.Participants.AddRange(ps); await db.SaveChangesAsync();
        await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE Participants SET RecipientParticipantId = {ps[2].Id} WHERE Id = {ps[0].Id}");
        var duplicate = await Assert.ThrowsAsync<SqliteException>(() => db.Database.ExecuteSqlInterpolatedAsync($"UPDATE Participants SET RecipientParticipantId = {ps[2].Id} WHERE Id = {ps[1].Id}"));
        Assert.Equal(19, duplicate.SqliteErrorCode);
        using var secondScope = f.Services.CreateScope(); var second = secondScope.ServiceProvider.GetRequiredService<SantaDb>();
        var stale = await second.Games.SingleAsync(x => x.Id == g.Id); g.Touch(); await db.SaveChangesAsync();
        stale.ChangeBudget(2); stale.Touch(); await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => second.SaveChangesAsync());
    }

    [Theory]
    [InlineData("POST", "/api/accounts")]
    [InlineData("POST", "/api/games")]
    [InlineData("PUT", "/api/games/00000000-0000-0000-0000-000000000001")]
    [InlineData("DELETE", "/api/games/00000000-0000-0000-0000-000000000001")]
    [InlineData("POST", "/api/participants")]
    [InlineData("PUT", "/api/participants/00000000-0000-0000-0000-000000000001")]
    [InlineData("DELETE", "/api/participants/00000000-0000-0000-0000-000000000001")]
    [InlineData("POST", "/api/wishes")]
    [InlineData("PUT", "/api/wishes/00000000-0000-0000-0000-000000000001")]
    [InlineData("DELETE", "/api/wishes/00000000-0000-0000-0000-000000000001")]
    [InlineData("POST", "/api/games/00000000-0000-0000-0000-000000000001/draw")]
    [InlineData("POST", "/api/games/00000000-0000-0000-0000-000000000001/complete")]
    public async Task EveryMutationRequiresAdmin(string method, string uri)
    {
        using var f = new ApiFactory { Demo = true }; using var c = f.CreateClient();
        var login = await c.PostAsJsonAsync("/api/auth/login", new { login = "demo1", password = f.AdminPassword });
        var body = await login.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.GetProperty("accessToken").GetString());
        using var request = new HttpRequestMessage(new HttpMethod(method), uri) { Content = JsonContent.Create(new { }) };
        Assert.Equal(HttpStatusCode.Forbidden, (await c.SendAsync(request)).StatusCode);
    }
}
