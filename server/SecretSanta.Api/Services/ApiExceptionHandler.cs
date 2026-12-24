using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using SecretSanta.Api.Models;

namespace SecretSanta.Api.Services;

public sealed class ApiExceptionHandler(IProblemDetailsService problems) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception error, CancellationToken cancellationToken)
    {
        var sql = error as SqliteException ?? error.InnerException as SqliteException;
        var status = error is RuleException rule ? rule.Status : error is DbUpdateConcurrencyException || sql?.SqliteErrorCode is 5 or 6 or 19 ? 409 : 500;
        context.Response.StatusCode = status;
        if (status == 401) context.Response.Headers.WWWAuthenticate = "Bearer";
        await problems.WriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = status == 400 && error is RuleException validation
                ? new ValidationProblemDetails(new Dictionary<string, string[]> { [validation.Field ?? "request"] = [validation.Message] }) { Status = 400 }
                : new ProblemDetails { Status = status, Title = status == 500 ? "Внутренняя ошибка сервера." :
                    error is RuleException r ? r.Message : "Конфликт данных. Обновите данные и повторите запрос." }
        });
        return true;
    }
}
