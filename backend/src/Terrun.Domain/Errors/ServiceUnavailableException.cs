namespace Terrun.Domain.Errors;

// An external service the request needs is not configured or not answering (for example, photo storage without R2)
public sealed class ServiceUnavailableException(string message, Exception? innerException = null)
    : DomainException(ErrorCodes.ServiceUnavailable, message, innerException);
