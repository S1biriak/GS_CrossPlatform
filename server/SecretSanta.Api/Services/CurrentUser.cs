using System.Security.Claims;

namespace SecretSanta.Api.Services;

public sealed class CurrentUser(IHttpContextAccessor accessor)
{
    public Guid Id => Guid.Parse(accessor.HttpContext!.User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public bool IsAdmin => accessor.HttpContext!.User.IsInRole("Admin");
}
