using System.Buffers.Text;
using System.Globalization;
using System.Text;

namespace Terrun.Api.Modules.Feed.Contracts;

// LLD §3.1: an opaque keyset cursor of the last item of a page: its time and its id ("<kind>:<source id>"). Items are
// ordered by time and, at the same time, by id, both descending
public readonly record struct FeedCursor(DateTimeOffset OccurredAt, string ItemId)
{
    public string Encode() =>
        Base64Url.EncodeToString(Encoding.UTF8.GetBytes($"{OccurredAt.UtcTicks.ToString(CultureInfo.InvariantCulture)}|{ItemId}"));

    public static bool TryParse(string value, out FeedCursor cursor)
    {
        cursor = default;
        try
        {
            var parts = Encoding.UTF8.GetString(Base64Url.DecodeFromChars(value)).Split('|');
            if (parts.Length == 2
                && long.TryParse(parts[0], NumberStyles.None, CultureInfo.InvariantCulture, out var ticks)
                && ticks >= 0 && ticks <= DateTime.MaxValue.Ticks
                && parts[1].Length is > 0 and <= 80)
            {
                cursor = new FeedCursor(new DateTimeOffset(ticks, TimeSpan.Zero), parts[1]);
                return true;
            }
        }
        catch (FormatException)
        {
            return false;
        }

        return false;
    }
}
