using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SecretSanta.Api.Data;

public sealed class SantaDbFactory : IDesignTimeDbContextFactory<SantaDb>
{
    public SantaDb CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__Santa") ?? "Data Source=santa.db;Foreign Keys=True";
        return new SantaDb(new DbContextOptionsBuilder<SantaDb>().UseSqlite(connection).Options);
    }
}
