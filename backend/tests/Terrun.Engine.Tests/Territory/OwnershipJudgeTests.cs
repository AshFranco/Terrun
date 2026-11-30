using Terrun.Engine.Territory;

namespace Terrun.Engine.Tests.Territory;

// LLD §4.3 and §9 (CTZ-50). territory.min_ownership_points = 3
public sealed class OwnershipJudgeTests
{
    private const int _minPoints = 3;
    private static readonly Guid _a = new("00000000-0000-0000-0000-00000000000a");
    private static readonly Guid _b = new("00000000-0000-0000-0000-00000000000b");

    [Fact]
    public void Judge_FirstRunnerWithEnoughPoints_GainsTheZone()
    {
        var verdict = OwnershipJudge.Judge(null, [new(_a, 4, 1)], _minPoints);

        Assert.Equal(new OwnershipVerdict(_a, 4, OwnershipChange.Gained), verdict);
    }

    [Fact]
    public void Judge_BelowTheMinimumPoints_NobodyOwnsTheZone()
    {
        var verdict = OwnershipJudge.Judge(null, [new(_a, 2, 1)], _minPoints);

        Assert.Equal(new OwnershipVerdict(null, 0, OwnershipChange.None), verdict);
    }

    // MT-10: B has more points than the owner A
    [Fact]
    [Trait("Case", "MT-10")]
    public void Judge_ChallengerWithMorePointsThanTheOwner_StealsTheZone()
    {
        var verdict = OwnershipJudge.Judge(_a, [new(_a, 5, 1), new(_b, 6, 2)], _minPoints);

        Assert.Equal(new OwnershipVerdict(_b, 6, OwnershipChange.Stolen), verdict);
    }

    // MT-11: a tie keeps the current owner, even if the challenger reached those points first
    [Fact]
    [Trait("Case", "MT-11")]
    public void Judge_TieBetweenOwnerAndChallenger_OwnerKeepsTheZone()
    {
        var verdict = OwnershipJudge.Judge(_a, [new(_b, 5, 1), new(_a, 5, 2)], _minPoints);

        Assert.Equal(new OwnershipVerdict(_a, 5, OwnershipChange.None), verdict);
    }

    // MT-12: the owner's points left the window and nobody else reaches the minimum
    [Fact]
    [Trait("Case", "MT-12")]
    public void Judge_OwnerWithoutPointsInTheWindowAndNoChallenger_LosesForInactivity()
    {
        var verdict = OwnershipJudge.Judge(_a, [new(_b, 2, 1)], _minPoints);

        Assert.Equal(new OwnershipVerdict(null, 0, OwnershipChange.LostInactivity), verdict);
    }

    // MT-12 (second branch): the owner's points left the window and someone else has the minimum
    [Fact]
    [Trait("Case", "MT-12")]
    public void Judge_OwnerWithoutPointsInTheWindowAndAChallengerOverTheMinimum_IsStolen()
    {
        var verdict = OwnershipJudge.Judge(_a, [new(_b, 3, 1)], _minPoints);

        Assert.Equal(new OwnershipVerdict(_b, 3, OwnershipChange.Stolen), verdict);
    }

    [Fact]
    public void Judge_TieWithoutOwner_WhoeverReachedThePointsFirstWins()
    {
        var verdict = OwnershipJudge.Judge(null, [new(_a, 4, 9), new(_b, 4, 3)], _minPoints);

        Assert.Equal(new OwnershipVerdict(_b, 4, OwnershipChange.Gained), verdict);
    }

    [Fact]
    public void Judge_OwnerStillAhead_KeepsTheZoneWithTheNewPoints()
    {
        var verdict = OwnershipJudge.Judge(_a, [new(_a, 8, 1), new(_b, 6, 2)], _minPoints);

        Assert.Equal(new OwnershipVerdict(_a, 8, OwnershipChange.None), verdict);
    }

    [Fact]
    public void Judge_NoPointsAtAllAndNoOwner_StaysFree()
    {
        Assert.Equal(new OwnershipVerdict(null, 0, OwnershipChange.None), OwnershipJudge.Judge(null, [], _minPoints));
    }
}
