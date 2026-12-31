using System.Globalization;
using System.Xml;
using Terrun.Domain.Activities;

namespace Terrun.Api.Modules.Activities.Services;

// CTZ-75: an activity as GPX 1.1, with one track segment per recorded segment and without the discarded points
public static class GpxExporter
{
    public const string ContentType = "application/gpx+xml";
    private const string _namespace = "http://www.topografix.com/GPX/1/1";
    private const string _defaultName = "Terrun";

    public static byte[] Write(Activity activity, IEnumerable<GpsPoint> points)
    {
        using var stream = new MemoryStream();
        using (var xml = XmlWriter.Create(stream, new XmlWriterSettings { Indent = true }))
        {
            xml.WriteStartElement("gpx", _namespace);
            xml.WriteAttributeString("version", "1.1");
            xml.WriteAttributeString("creator", "Terrun");
            xml.WriteStartElement("metadata", _namespace);
            xml.WriteElementString("time", _namespace, Utc(activity.StartedAt));
            xml.WriteEndElement();
            xml.WriteStartElement("trk", _namespace);
            xml.WriteElementString("name", _namespace, Clean(activity.Title) ?? _defaultName);
            xml.WriteElementString("type", _namespace, activity.Type == ActivityType.Walk ? "walking" : "running");
            foreach (var segment in points.Where(p => !p.IsDiscarded).OrderBy(p => p.Seq).GroupBy(p => p.Segment))
            {
                xml.WriteStartElement("trkseg", _namespace);
                foreach (var point in segment)
                {
                    WritePoint(xml, point);
                }

                xml.WriteEndElement();
            }

            xml.WriteEndElement();
            xml.WriteEndElement();
        }

        return stream.ToArray();
    }

    private static void WritePoint(XmlWriter xml, GpsPoint point)
    {
        xml.WriteStartElement("trkpt", _namespace);
        xml.WriteAttributeString("lat", point.Lat.ToString("0.0######", CultureInfo.InvariantCulture));
        xml.WriteAttributeString("lon", point.Lon.ToString("0.0######", CultureInfo.InvariantCulture));
        if (point.AltitudeM is { } altitude)
        {
            xml.WriteElementString("ele", _namespace, altitude.ToString("0.0", CultureInfo.InvariantCulture));
        }

        xml.WriteElementString("time", _namespace, Utc(point.RecordedAt));
        xml.WriteEndElement();
    }

    // Characters XML does not allow (a title can carry one) are dropped instead of failing the export
    private static string? Clean(string? text) =>
        string.IsNullOrWhiteSpace(text) ? null : string.Concat(text.Where(c => XmlConvert.IsXmlChar(c) || char.IsSurrogate(c)));

    private static string Utc(DateTimeOffset at) => at.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
}
