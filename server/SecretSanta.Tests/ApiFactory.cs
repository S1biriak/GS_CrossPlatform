using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace SecretSanta.Tests;

public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public string DbPath { get; } = Path.Combine(Path.GetTempPath(), $"santa-{Guid.NewGuid():N}.db");
    public string AdminPassword { get; } = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(18));
    public string Key { get; } = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
    public bool Demo { get; set; }
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureAppConfiguration((_, c) => c.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:Santa"] = $"Data Source={DbPath};Default Timeout=5",
            ["Jwt:Key"] = Key, ["Bootstrap:Login"] = "admin", ["Bootstrap:Password"] = AdminPassword,
            ["Demo:Enabled"] = Demo.ToString(), ["Demo:Password"] = AdminPassword,
            ["AllowedHosts"] = "*"
        }));
    }
    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing) { Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools(); foreach (var path in new[] { DbPath, DbPath + "-wal", DbPath + "-shm" }) if (File.Exists(path)) File.Delete(path); }
    }
}
