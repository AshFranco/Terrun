using Terrun.Domain.Identity;

namespace Terrun.Infrastructure.Persistence.Seed;

// Legal texts written in CTZ-27 (docs/producto/legal/). Fixed ids keep the migrations stable. A published version is
// never edited, because runners accepted that exact text: a change is a new file and a new entry here
internal static class LegalDocumentSeed
{
    private const string _legalTextsBaseUrl = "https://github.com/AshFranco/Terrun/blob/HEAD/docs/producto/legal/";

    // CTZ-27 published the texts on 17/11/2026 (the initial migration had a provisional 15/11)
    private static readonly DateTimeOffset _effectiveFrom = new(2026, 11, 17, 0, 0, 0, TimeSpan.Zero);

    // Privacy 1.1: the map also uses the location while the app is open, and the map provider is OpenFreeMap (D-87)
    private static readonly DateTimeOffset _privacy11EffectiveFrom = new(2026, 12, 28, 0, 0, 0, TimeSpan.Zero);

    // Terms 1.1: the recording notification needs the permission on Android 13+, and the map provider is OpenFreeMap (D-94)
    private static readonly DateTimeOffset _terms11EffectiveFrom = new(2027, 1, 4, 0, 0, 0, TimeSpan.Zero);

    public static readonly LegalDocument[] All =
    [
        new()
        {
            Id = new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e01"),
            Type = LegalDocumentType.Terms,
            Version = "1.0",
            Url = _legalTextsBaseUrl + "terminos-v1.0.md",
            EffectiveFrom = _effectiveFrom,
        },
        new()
        {
            Id = new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e02"),
            Type = LegalDocumentType.Privacy,
            Version = "1.0",
            Url = _legalTextsBaseUrl + "privacidad-v1.0.md",
            EffectiveFrom = _effectiveFrom,
        },
        new()
        {
            Id = new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e03"),
            Type = LegalDocumentType.Privacy,
            Version = "1.1",
            Url = _legalTextsBaseUrl + "privacidad-v1.1.md",
            EffectiveFrom = _privacy11EffectiveFrom,
        },
        new()
        {
            Id = new Guid("6f1c2d0e-7a4b-4c5d-9e8f-0a1b2c3d4e04"),
            Type = LegalDocumentType.Terms,
            Version = "1.1",
            Url = _legalTextsBaseUrl + "terminos-v1.1.md",
            EffectiveFrom = _terms11EffectiveFrom,
        },
    ];
}
