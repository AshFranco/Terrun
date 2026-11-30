using Terrun.Api.Modules.Profiles.Photos;

namespace Terrun.Api.Tests.Profiles;

// CTZ-105: the signer reproduces the presigned URL example of the AWS Signature Version 4 documentation exactly
public sealed class S3RequestSignerTests
{
    [Fact]
    public void Presign_AwsDocumentationExample_ProducesTheSameSignature()
    {
        var credentials = new S3Credentials("AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", "us-east-1");

        var url = S3RequestSigner.Presign(
            HttpMethod.Get,
            new Uri("https://examplebucket.s3.amazonaws.com/test.txt"),
            new Dictionary<string, string>(),
            TimeSpan.FromHours(24),
            new DateTimeOffset(2013, 5, 24, 0, 0, 0, TimeSpan.Zero),
            credentials);

        Assert.Equal(
            "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256"
            + "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request"
            + "&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host"
            + "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
            url.AbsoluteUri);
    }
}
