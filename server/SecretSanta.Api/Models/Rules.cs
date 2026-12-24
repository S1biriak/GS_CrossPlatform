namespace SecretSanta.Api.Models;

public sealed class RuleException(int status, string message, string? field = null) : Exception(message)
{
    public int Status { get; } = status;
    public string? Field { get; } = field;
}

public static class Rules
{
    public static string Text(string? value, string field, int max)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Trim().Length > max)
            throw new RuleException(400, $"{field}: требуется от 1 до {max} символов.", field);
        return value.Trim();
    }

    public static string Description(string? value)
    {
        if (value?.Length > 2000) throw new RuleException(400, "Описание длиннее 2000 символов.", "description");
        return value?.Trim() ?? "";
    }

    public static long Cents(decimal value, bool positive = false)
    {
        if (value < 0 || (positive && value == 0) || value > 1_000_000_000m || decimal.Round(value, 2) != value)
            throw new RuleException(400, "Сумма должна иметь не более двух знаков после запятой и быть в допустимых пределах.", positive ? "budget" : "estimatedPrice");
        return checked((long)(value * 100));
    }
}

public enum GameStatus { Registration, Drawn, Completed }
