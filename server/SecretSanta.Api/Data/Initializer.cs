using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.Auth;
using SecretSanta.Api.Models;

namespace SecretSanta.Api.Data;

public static class Initializer
{
    public static async Task Run(IServiceProvider services, IConfiguration config)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<SantaDb>();
        await db.Database.MigrateAsync();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        if (!await db.Accounts.AnyAsync(a => a.Role == "Admin"))
        {
            var login = config["Bootstrap:Login"];
            var password = config["Bootstrap:Password"];
            if (string.IsNullOrWhiteSpace(login) || string.IsNullOrWhiteSpace(password))
                throw new InvalidOperationException("Configure Bootstrap:Login and Bootstrap:Password locally before first startup.");
            await accounts.Create(login, password, "Admin");
        }
        if (!config.GetValue<bool>("Demo:Enabled")) return;
        await using var tx = await db.Database.BeginTransactionAsync();
        if (await db.Accounts.AnyAsync(a => a.NormalizedLogin == "DEMO1")) return;
        var demoPassword = config["Demo:Password"] ?? throw new InvalidOperationException("Configure Demo:Password locally.");
        var users = new List<UserAccount>();
        for (var i = 1; i <= 5; i++) users.Add(await accounts.Create($"demo{i}", demoPassword));
        db.Games.Add(new Game("Пустая игра", "Для демонстрации пустых отчётов", 2000, DateOnly.FromDateTime(DateTime.UtcNow.AddDays(20))));
        foreach (var archive in new[] { false, true })
        {
            var game = new Game(archive ? "Архивная игра" : "Новогодний обмен", "Демонстрационные данные", 2000, DateOnly.FromDateTime(DateTime.UtcNow.AddDays(20)));
            db.Games.Add(game);
            var participants = users.Select((a, i) => new Participant(game, a.Id, $"Участник {i + 1}")).ToArray();
            db.Participants.AddRange(participants);
            for (var i = 0; i < 4; i++) db.Wishes.Add(new Wish(game, participants[i], $"Подарок {i + 1}", "Идея подарка", null, i == 3 ? null : (i + 1) * 1000));
            await db.SaveChangesAsync();
            if (archive) { game.Draw(participants); game.Complete(); await db.SaveChangesAsync(); }
        }
        await db.SaveChangesAsync(); await tx.CommitAsync();
    }
}
