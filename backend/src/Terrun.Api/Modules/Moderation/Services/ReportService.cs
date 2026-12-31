using System.Net;
using Microsoft.EntityFrameworkCore;
using Terrun.Api.Modules.Activities.Services;
using Terrun.Api.Modules.Moderation.Contracts;
using Terrun.Api.Modules.Social.Services;
using Terrun.Domain.Common;
using Terrun.Domain.Errors;
using Terrun.Domain.Moderation;
using Terrun.Infrastructure.Persistence;

namespace Terrun.Api.Modules.Moderation.Services;

// LLD §3.2 (M12, CTZ-77; P-33): runners report what they can see and the staff resolves it
public sealed class ReportService(TerrunDbContext db, RunnerDirectory runners, UserModerationService users, TimeProvider clock)
{
    // Reporting the same thing again answers the first report, so the app can send it twice without harm
    public async Task<ReportCreatedResponse> CreateAsync(Guid reporterId, CreateReportRequest request, CancellationToken cancellationToken)
    {
        var (type, targetId) = (request.TargetType!.Value, request.TargetId);
        var authorId = await FindVisibleAuthorAsync(reporterId, type, targetId, cancellationToken)
            ?? throw new NotFoundException("What you report does not exist or is not visible to you.");
        if (authorId == reporterId)
        {
            throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "You cannot report yourself or something of yours.");
        }

        var details = string.IsNullOrWhiteSpace(request.Details) ? null : request.Details.Trim();
        await db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO report (reporter_id, target_type, target_id, reason, details, status, created_at)
            VALUES ({reporterId}, {type}, {targetId}, {request.Reason!.Value}, {details}, {ReportStatus.Open}, {clock.GetUtcNow()})
            ON CONFLICT DO NOTHING
            """,
            cancellationToken);
        return await db.Reports.AsNoTracking()
            .Where(r => r.ReporterId == reporterId && r.TargetType == type && r.TargetId == targetId)
            .Select(r => new ReportCreatedResponse(r.Id, r.Status))
            .SingleAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ReportResponse>> ListAsync(ReportListQuery query, CancellationToken cancellationToken)
    {
        var reports = db.Reports.AsNoTracking().Where(r => r.Status == query.Status);
        reports = query.Status is ReportStatus.Open or ReportStatus.InReview
            ? reports.OrderBy(r => r.CreatedAt).ThenBy(r => r.Id)
            : reports.OrderByDescending(r => r.ResolvedAt).ThenBy(r => r.Id);
        return await LoadAsync(await reports.Take(query.Limit).ToListAsync(cancellationToken), cancellationToken);
    }

    public async Task<ReportResponse> ResolveAsync(Guid staffId, Guid reportId, ResolveReportRequest request, IPAddress? ip, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var report = await db.Reports.FromSql($"SELECT * FROM report WHERE id = {reportId} FOR UPDATE").SingleOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("The report does not exist.");
        if (report.Status is ReportStatus.Resolved or ReportStatus.Dismissed)
        {
            throw new ConflictException(ErrorCodes.ReviewAlreadyResolved, "The report was already resolved.");
        }

        switch (request.Action)
        {
            case ReportAction.HideContent:
                await HideAsync(report, cancellationToken);
                break;
            case ReportAction.SuspendUser:
                var target = (await TargetsAsync([report], cancellationToken)).GetValueOrDefault((report.TargetType, report.TargetId))
                    ?? throw TargetIsGone();
                await users.ApplySuspensionAsync(staffId, target.UserId, isSuspended: true, request.Note, ip, cancellationToken);
                break;
        }

        report.Resolution = string.IsNullOrWhiteSpace(request.Note) ? report.Resolution : request.Note.Trim();
        report.ResolvedBy = staffId;
        report.Status = request.Decision switch
        {
            ReportDecision.TakeInReview => ReportStatus.InReview,
            ReportDecision.Resolve => ReportStatus.Resolved,
            _ => ReportStatus.Dismissed,
        };
        report.ResolvedAt = report.Status == ReportStatus.InReview ? null : clock.GetUtcNow();
        db.RecordReport(staffId, report, request.Action.ToString(), ip);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return (await LoadAsync([report], cancellationToken))[0];
    }

    // The author of a visible target, or null. The rule is the one of the screen where the button is
    private async Task<Guid?> FindVisibleAuthorAsync(Guid viewerId, ReportTarget type, Guid targetId, CancellationToken cancellationToken)
    {
        var visible = runners.VisibleRunners(viewerId).Select(p => p.UserId);
        var activities = db.Activities.AsNoTracking().Where(ActivityVisibility.VisibleTo(viewerId, db));
        return type switch
        {
            ReportTarget.User => await visible.Where(id => id == targetId).Select(id => (Guid?)id).SingleOrDefaultAsync(cancellationToken),
            ReportTarget.Activity => await activities.Where(a => a.Id == targetId).Select(a => (Guid?)a.UserId).SingleOrDefaultAsync(cancellationToken),
            ReportTarget.Comment => await db.Comments.AsNoTracking()
                .Where(c => c.Id == targetId && c.DeletedAt == null && visible.Contains(c.UserId) && activities.Any(a => a.Id == c.ActivityId))
                .Select(c => (Guid?)c.UserId).SingleOrDefaultAsync(cancellationToken),
            _ => await db.Clubs.AsNoTracking().Where(c => c.Id == targetId).Select(c => (Guid?)c.CreatorId).SingleOrDefaultAsync(cancellationToken),
        };
    }

    // A profile or a club has nothing to hide: there the action is to suspend, or to dismiss
    private async Task HideAsync(Report report, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var hidden = report.TargetType switch
        {
            ReportTarget.Comment => await db.Comments.Where(c => c.Id == report.TargetId)
                .ExecuteUpdateAsync(set => set.SetProperty(c => c.DeletedAt, c => c.DeletedAt ?? now), cancellationToken),
            ReportTarget.Activity => await db.Activities.Where(a => a.Id == report.TargetId)
                .ExecuteUpdateAsync(set => set.SetProperty(a => a.Visibility, Visibility.Private), cancellationToken),
            _ => throw new BusinessRuleException(ErrorCodes.BusinessRuleViolation, "Only a comment or an activity can be hidden."),
        };
        if (hidden == 0)
        {
            throw TargetIsGone();
        }
    }

    private async Task<IReadOnlyList<ReportResponse>> LoadAsync(IReadOnlyList<Report> reports, CancellationToken cancellationToken)
    {
        var targets = await TargetsAsync(reports, cancellationToken);
        var reporterIds = reports.Select(r => r.ReporterId).Distinct().ToList();
        var handles = await db.Profiles.AsNoTracking().Where(p => reporterIds.Contains(p.UserId)).ToDictionaryAsync(p => p.UserId, p => p.Handle, cancellationToken);
        return [.. reports.Select(r => new ReportResponse(
            r.Id, r.Status, r.TargetType, r.TargetId, targets.GetValueOrDefault((r.TargetType, r.TargetId)), r.Reason, r.Details,
            r.ReporterId, handles[r.ReporterId], r.ResolvedBy, r.Resolution, r.CreatedAt, r.ResolvedAt))];
    }

    // One query per kind of target, whatever the number of reports
    private async Task<Dictionary<(ReportTarget Type, Guid Id), ReportTargetResponse>> TargetsAsync(IReadOnlyList<Report> reports, CancellationToken cancellationToken)
    {
        var targets = new Dictionary<(ReportTarget, Guid), ReportTargetResponse>();
        foreach (var group in reports.GroupBy(r => r.TargetType))
        {
            var ids = group.Select(r => r.TargetId).Distinct().ToList();
            var rows = group.Key switch
            {
                ReportTarget.User => db.Profiles.Where(p => ids.Contains(p.UserId)).Select(p => new { Id = p.UserId, p.UserId, Text = p.Bio }),
                ReportTarget.Activity => db.Activities.Where(a => ids.Contains(a.Id)).Select(a => new { a.Id, a.UserId, Text = a.Title }),
                ReportTarget.Comment => db.Comments.Where(c => ids.Contains(c.Id)).Select(c => new { c.Id, c.UserId, Text = (string?)c.Body }),
                _ => db.Clubs.Where(c => ids.Contains(c.Id)).Select(c => new { c.Id, UserId = c.CreatorId, Text = (string?)c.Name }),
            };
            foreach (var row in await rows.Join(db.Profiles, r => r.UserId, p => p.UserId, (r, p) => new { r.Id, r.UserId, r.Text, p.Handle }).ToListAsync(cancellationToken))
            {
                targets[(group.Key, row.Id)] = new ReportTargetResponse(row.UserId, row.Handle, row.Text);
            }
        }

        return targets;
    }

    private static BusinessRuleException TargetIsGone() =>
        new(ErrorCodes.BusinessRuleViolation, "What was reported no longer exists: resolve it without an action.");
}
