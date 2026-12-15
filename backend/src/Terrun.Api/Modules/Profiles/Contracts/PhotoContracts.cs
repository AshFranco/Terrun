namespace Terrun.Api.Modules.Profiles.Contracts;

// CTZ-105 (RF-07, D-50): step 1 of changing the photo. The app says what it will upload and gets a signed URL
public sealed record PhotoUploadUrlRequest(string ContentType, long SizeBytes);

// The app sends PUT uploadUrl with exactly these headers and the image as the body, then confirms with PUT /me/photo
public sealed record PhotoUploadUrlResponse(
    Uri UploadUrl,
    string Method,
    IReadOnlyDictionary<string, string> Headers,
    string Key,
    DateTimeOffset ExpiresAt);

// Step 2: the key returned by step 1, once the upload finished
public sealed record SetPhotoRequest(string Key);
