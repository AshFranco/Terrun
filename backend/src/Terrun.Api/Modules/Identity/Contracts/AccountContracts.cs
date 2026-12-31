namespace Terrun.Api.Modules.Identity.Contracts;

// LLD §3.2 (M1, CTZ-76; P-32)

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword, string? Device = null);

// Deleting cannot be undone: the runner types their @handle, and the password too when the account has one
public sealed record DeleteMyAccountRequest(string Handle, string? Password = null);
