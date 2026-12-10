using jkcnsl_cache;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace JkEpg.Tests;

public sealed class EpgStorageRecoveryTests
{
    [Fact]
    public async Task CorruptDatabaseIsQuarantinedAndRecreated()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"jk-epg-{Guid.NewGuid():N}");
        Directory.CreateDirectory(directory);
        try
        {
            var database = Path.Combine(directory, "epg.db");
            await File.WriteAllTextAsync(database, "not a sqlite database");
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["EpgStorage:DbPath"] = database,
                ["EpgStorage:RetentionDays"] = "1",
            }).Build();
            var storage = new EpgStorageService(config, NullLogger<EpgStorageService>.Instance);

            await storage.StartAsync(CancellationToken.None);
            await storage.StopAsync(CancellationToken.None);

            Assert.NotNull(storage.LastRecovery);
            Assert.NotNull(storage.LastRecovery.BackupPath);
            Assert.True(File.Exists(storage.LastRecovery.BackupPath));
            Assert.Empty(storage.QueryPrograms(DateTimeOffset.UtcNow, DateTimeOffset.UtcNow.AddHours(1)));
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            if (Directory.Exists(directory))
                Directory.Delete(directory, recursive: true);
        }
    }

    [Fact]
    public async Task SaveProgramsRemovesRescheduledGhostRows()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"jk-epg-{Guid.NewGuid():N}");
        Directory.CreateDirectory(directory);
        try
        {
            var database = Path.Combine(directory, "epg.db");
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["EpgStorage:DbPath"] = database,
                ["EpgStorage:RetentionDays"] = "7",
            }).Build();
            var storage = new EpgStorageService(config, NullLogger<EpgStorageService>.Instance);

            await storage.StartAsync(CancellationToken.None);
            await storage.StopAsync(CancellationToken.None);

            var start = DateTimeOffset.UtcNow.AddHours(1);
            storage.SavePrograms("jk1", new[]
            {
                new EpgProgram("Original", start, start.AddHours(1), "tver", null, null),
            });
            storage.SavePrograms("jk1", new[]
            {
                new EpgProgram("Rescheduled", start.AddMinutes(15), start.AddHours(1), "tver", null, null),
            });

            var programs = storage.QueryPrograms(start.AddMinutes(-5), start.AddHours(2));
            var list = Assert.Contains("jk1", programs);
            var item = Assert.Single(list);
            Assert.Equal("Rescheduled", item.Title);
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            if (Directory.Exists(directory))
                Directory.Delete(directory, recursive: true);
        }
    }
}
