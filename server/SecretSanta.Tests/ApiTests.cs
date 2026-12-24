using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using SecretSanta.Api.Data;
using Xunit;

namespace SecretSanta.Tests;

public sealed class ApiTests
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static async Task<JsonElement> Read(HttpResponseMessage r, HttpStatusCode expected = HttpStatusCode.OK)
    {
        var body = await r.Content.ReadAsStringAsync(); Assert.True(r.StatusCode == expected, $"Expected {(int)expected}, got {(int)r.StatusCode}: {body}");
        return JsonDocument.Parse(string.IsNullOrEmpty(body) ? "null" : body).RootElement.Clone();
    }
    private static async Task Login(HttpClient c, string login, string password)
    {
        var body = await Read(await c.PostAsJsonAsync("/api/auth/login", new { login, password }));
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.GetProperty("accessToken").GetString());
    }
    private static async Task<Guid> Game(HttpClient c, decimal budget = 2000) => (await Read(await c.PostAsJsonAsync("/api/games", new { title = "Игра", budget, exchangeDate = "2027-01-01" }), HttpStatusCode.Created)).GetProperty("id").GetGuid();
    private static async Task<Guid> Participant(HttpClient c, Guid gameId, Guid userAccountId, string name = "User") =>
        (await Read(await c.PostAsJsonAsync("/api/participants", new { gameId, userAccountId, displayName = name }), HttpStatusCode.Created)).GetProperty("id").GetGuid();
    private static async Task<Guid> Account(HttpClient c, string login, string password) =>
        (await Read(await c.PostAsJsonAsync("/api/accounts", new { login, password }), HttpStatusCode.Created)).GetProperty("id").GetGuid();
    private static async Task<Guid> Wish(HttpClient c, Guid participantId, decimal? price) =>
        (await Read(await c.PostAsJsonAsync("/api/wishes", new { participantId, title = "Книга", estimatedPrice = price }), HttpStatusCode.Created)).GetProperty("id").GetGuid();

    [Fact]
    public async Task CrudReportsDrawIsolationAndArchive()
    {
        using var f = new ApiFactory(); using var admin = f.CreateClient(); using var user = f.CreateClient();
        await Read(await user.GetAsync("/api/reports/games"), HttpStatusCode.Unauthorized);
        await Login(admin, "admin", f.AdminPassword);
        await Read(await admin.PostAsJsonAsync("/api/auth/login", new { login = "admin", password = "wrong" }), HttpStatusCode.Unauthorized);
        var accounts = new List<Guid>(); var ps = new List<Guid>(); var g = await Game(admin);
        for (var i = 0; i < 4; i++) { accounts.Add(await Account(admin, $"user{i}", f.AdminPassword)); ps.Add(await Participant(admin, g, accounts[i])); }
        await Read(await admin.PostAsJsonAsync("/api/participants", new { gameId = g, userAccountId = accounts[0], displayName = "Duplicate" }), HttpStatusCode.Conflict);
        await Read(await admin.PostAsJsonAsync("/api/games", new { title = " ", budget = 1, exchangeDate = "2027-01-01" }), HttpStatusCode.BadRequest);
        await Read(await admin.PostAsJsonAsync("/api/accounts", new { login = "rogue", password = f.AdminPassword, role = "Admin" }), HttpStatusCode.BadRequest);
        var wishes = new[] { await Wish(admin, ps[0], 1000), await Wish(admin, ps[0], 2000), await Wish(admin, ps[1], 3000), await Wish(admin, ps[2], null) };
        await Read(await admin.PostAsJsonAsync("/api/wishes", new { participantId = ps[0], title = "Bad", link = "ftp://example.org", estimatedPrice = 1 }), HttpStatusCode.BadRequest);
        var budget = await Read(await admin.GetAsync($"/api/reports/games/{g}/budget"));
        Assert.Equal(3, budget.GetProperty("knownPriceCount").GetInt32()); Assert.Equal(1, budget.GetProperty("unknownPriceCount").GetInt32());
        Assert.Equal(1000, budget.GetProperty("minimum").GetDecimal()); Assert.Equal(3000, budget.GetProperty("maximum").GetDecimal());
        Assert.Equal(2000, budget.GetProperty("average").GetDecimal()); Assert.Equal(1, budget.GetProperty("overBudgetCount").GetInt32());
        var ready = await Read(await admin.GetAsync($"/api/reports/games/{g}/readiness"));
        Assert.Equal(4, ready.GetProperty("participantCount").GetInt32()); Assert.Equal(3, ready.GetProperty("participantsWithWishes").GetInt32());
        var reports = await Read(await admin.GetAsync("/api/reports/games")); Assert.Equal(4, reports[0].GetProperty("participantCount").GetInt32()); Assert.Equal(4, reports[0].GetProperty("wishCount").GetInt32());
        var foreign = await Game(admin); await Login(user, "user0", f.AdminPassword);
        await Read(await user.PostAsJsonAsync("/api/games", new { }), HttpStatusCode.Forbidden);
        await Read(await user.GetAsync($"/api/games/{foreign}"), HttpStatusCode.NotFound);
        await Read(await user.GetAsync($"/api/reports/games/{foreign}/budget"), HttpStatusCode.NotFound);
        await Read(await user.GetAsync($"/api/me/games/{foreign}/recipient"), HttpStatusCode.NotFound);
        await Read(await user.GetAsync($"/api/me/games/{g}/recipient"), HttpStatusCode.Conflict);
        await Read(await user.GetAsync($"/api/participants/{ps[1]}"), HttpStatusCode.NotFound);
        await Read(await user.GetAsync($"/api/wishes/{wishes[2]}"), HttpStatusCode.NotFound);
        var ownReports = await Read(await user.GetAsync("/api/reports/games")); Assert.Single(ownReports.EnumerateArray());
        await Read(await admin.GetAsync($"/api/me/games/{g}/recipient"), HttpStatusCode.NotFound);
        await Read(await admin.PostAsync($"/api/games/{g}/draw", null));
        await Read(await admin.PostAsync($"/api/games/{g}/draw", null), HttpStatusCode.Conflict);
        var recipient = await Read(await user.GetAsync($"/api/me/games/{g}/recipient"));
        var recipientId = recipient.GetProperty("recipient").GetProperty("id").GetGuid(); Assert.NotEqual(ps[0], recipientId);
        var visible = await Read(await user.GetAsync($"/api/participants?gameId={g}")); Assert.Equal(2, visible.GetArrayLength());
        var all = await Read(await admin.GetAsync($"/api/participants?gameId={g}")); Assert.DoesNotContain("recipient", all.ToString(), StringComparison.OrdinalIgnoreCase);
        await Read(await admin.PostAsJsonAsync("/api/participants", new { gameId = g, userAccountId = accounts[0], displayName = "X" }), HttpStatusCode.Conflict);
        await Read(await admin.PutAsJsonAsync($"/api/participants/{ps[0]}", new { displayName = "New" }), HttpStatusCode.Conflict);
        await Read(await admin.DeleteAsync($"/api/participants/{ps[0]}"), HttpStatusCode.Conflict);
        await Read(await admin.PostAsJsonAsync("/api/wishes", new { participantId = ps[0], title = "Late" }), HttpStatusCode.Conflict);
        await Read(await admin.PutAsJsonAsync($"/api/wishes/{wishes[0]}", new { participantId = ps[0], title = "Late" }), HttpStatusCode.Conflict);
        await Read(await admin.DeleteAsync($"/api/wishes/{wishes[0]}"), HttpStatusCode.Conflict);
        var current = await Read(await admin.GetAsync($"/api/games/{g}"));
        await Read(await admin.PutAsJsonAsync($"/api/games/{g}", new { title = "Late", budget = 2, exchangeDate = "2027-01-01", version = current.GetProperty("version").GetInt64() }), HttpStatusCode.Conflict);
        await Read(await admin.DeleteAsync($"/api/games/{g}"), HttpStatusCode.Conflict);
        await Read(await admin.PostAsync($"/api/games/{g}/complete", null));
        await Read(await admin.PostAsync($"/api/games/{g}/complete", null), HttpStatusCode.Conflict);
        var archive = await Read(await user.GetAsync($"/api/me/games/{g}/recipient")); Assert.Equal(recipientId, archive.GetProperty("recipient").GetProperty("id").GetGuid());
        await Read(await admin.DeleteAsync($"/api/games/{foreign}"), HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task ConcurrentDrawCommitsExactlyOneResult()
    {
        using var f = new ApiFactory(); using var c = f.CreateClient(); await Login(c, "admin", f.AdminPassword); var g = await Game(c);
        for (var i = 0; i < 4; i++) await Participant(c, g, await Account(c, $"racer{i}", f.AdminPassword));
        using var second = f.CreateClient(); second.DefaultRequestHeaders.Authorization = c.DefaultRequestHeaders.Authorization;
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        async Task<HttpResponseMessage> Draw(HttpClient client) { await gate.Task; return await client.PostAsync($"/api/games/{g}/draw", null); }
        var a = Task.Run(() => Draw(c)); var b = Task.Run(() => Draw(second)); gate.SetResult();
        var results = await Task.WhenAll(a, b);
        Assert.Single(results, r => r.StatusCode == HttpStatusCode.OK); Assert.Single(results, r => r.StatusCode == HttpStatusCode.Conflict);
        using var scope = f.Services.CreateScope(); var db = scope.ServiceProvider.GetRequiredService<SantaDb>();
        var ps = await db.Participants.Where(p => p.GameId == g).ToArrayAsync();
        Assert.Equal(4, ps.Select(p => p.RecipientParticipantId).Distinct().Count()); Assert.All(ps, p => { Assert.NotNull(p.RecipientParticipantId); Assert.NotEqual(p.Id, p.RecipientParticipantId); });
    }

    [Fact]
    public async Task EmptyUnknownZeroReportsSortingAndCascadeDeletion()
    {
        using var f = new ApiFactory(); using var c = f.CreateClient(); await Login(c, "admin", f.AdminPassword); var g = await Game(c, 0.01m);
        var empty = await Read(await c.GetAsync($"/api/reports/games/{g}/budget")); Assert.Equal(JsonValueKind.Null, empty.GetProperty("average").ValueKind);
        var p = await Participant(c, g, await Account(c, "empty", f.AdminPassword)); var w = await Wish(c, p, null);
        var unknown = await Read(await c.GetAsync($"/api/reports/games/{g}/budget")); Assert.Equal(1, unknown.GetProperty("unknownPriceCount").GetInt32());
        Assert.Equal(JsonValueKind.Null, unknown.GetProperty("minimum").ValueKind);
        await Read(await c.PutAsJsonAsync($"/api/wishes/{w}", new { participantId = p, title = "Zero", estimatedPrice = 0m }));
        await Wish(c, p, 0.02m); var report = await Read(await c.GetAsync($"/api/reports/games/{g}/budget")); Assert.Equal(0.01m, report.GetProperty("average").GetDecimal());
        var sorted = await Read(await c.GetAsync($"/api/wishes?gameId={g}&sort=-estimatedPrice")); Assert.Equal(0.02m, sorted[0].GetProperty("estimatedPrice").GetDecimal());
        await Read(await c.PutAsJsonAsync($"/api/participants/{p}", new { displayName = "Updated" }));
        await Read(await c.DeleteAsync($"/api/wishes/{w}"), HttpStatusCode.NoContent);
        await Read(await c.DeleteAsync($"/api/participants/{p}"), HttpStatusCode.NoContent);
        Assert.Empty((await Read(await c.GetAsync($"/api/wishes?gameId={g}"))).EnumerateArray());
        var old = await Read(await c.GetAsync($"/api/games/{g}")); var version = old.GetProperty("version").GetInt64();
        await Read(await c.PutAsJsonAsync($"/api/games/{g}", new { title = "Updated", budget = 1, exchangeDate = "2027-01-01", version }));
        await Read(await c.PutAsJsonAsync($"/api/games/{g}", new { title = "Stale", budget = 1, exchangeDate = "2027-01-01", version }), HttpStatusCode.Conflict);
        var p2 = await Participant(c, g, (await Read(await c.GetAsync("/api/me"))).GetProperty("id").GetGuid()); await Wish(c, p2, 1);
        await Read(await c.DeleteAsync($"/api/games/{g}"), HttpStatusCode.NoContent);
        await Read(await c.GetAsync($"/api/participants/{p2}"), HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task TokenValidationRejectsInvalidExpiredWrongIssuerAndAudience()
    {
        using var f = new ApiFactory(); using var c = f.CreateClient();
        foreach (var variant in new[] { "expired", "issuer", "audience", "signature", "malformed" })
        {
            var token = new JwtSecurityToken(variant == "issuer" ? "Other" : "SecretSanta", variant == "audience" ? "Other" : "SecretSanta.Client",
                [new Claim(ClaimTypes.NameIdentifier, Guid.NewGuid().ToString())],
                expires: variant == "expired" ? DateTime.UtcNow.AddMinutes(-1) : DateTime.UtcNow.AddMinutes(1),
                signingCredentials: new(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(variant == "signature" ? new string('x', 64) : f.Key)), SecurityAlgorithms.HmacSha256));
            c.DefaultRequestHeaders.Authorization = new("Bearer", variant == "malformed" ? "invalid" : new JwtSecurityTokenHandler().WriteToken(token));
            await Read(await c.GetAsync("/api/me"), HttpStatusCode.Unauthorized);
        }
    }

    [Fact]
    public async Task DemoSeedAndMigrationsAreIdempotentAndPersisted()
    {
        using var f = new ApiFactory { Demo = true }; using var c = f.CreateClient(); await Login(c, "admin", f.AdminPassword);
        using (var scope = f.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<SantaDb>(); Assert.Equal(3, await db.Games.CountAsync()); Assert.Equal(6, await db.Accounts.CountAsync());
        }
        await SecretSanta.Api.Data.Initializer.Run(f.Services, f.Services.GetRequiredService<Microsoft.Extensions.Configuration.IConfiguration>());
        var options = new DbContextOptionsBuilder<SantaDb>().UseSqlite($"Data Source={f.DbPath}").Options;
        await using var reconnected = new SantaDb(options);
        Assert.Equal(3, await reconnected.Games.CountAsync()); Assert.Equal(6, await reconnected.Accounts.CountAsync());
        Assert.NotEmpty(await reconnected.Database.GetAppliedMigrationsAsync());
        Assert.All(await reconnected.Accounts.ToArrayAsync(), a => Assert.NotEqual(f.AdminPassword, a.PasswordHash));
    }
}
