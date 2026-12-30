import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Construction,
  FileText,
  Layers,
  MapPin,
  Percent,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AnalyticsSummary, Issue } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface AnalyticsDashboardData {
  summary: AnalyticsSummary;
  performance: {
    resolved_count: number;
    avg_hours: number | null;
    median_hours: number | null;
    fastest_hours: number | null;
    longest_hours: number | null;
    resolution_rate: number;
    overdue_count: number;
  };
  by_category: { category: string; count: number }[];
  by_status: { status: string; count: number }[];
  by_department: { department: string; total: number; resolved: number }[];
}

type TimeRange = '7d' | '30d' | '6m' | '12m' | 'all';

const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '6m', label: 'Last 6 months' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
];

function getActivityLabel(status: Issue['status']): string {
  switch (status) {
    case 'resolved':
    case 'closed':
      return 'Issue Resolved';
    case 'in_progress':
      return 'Work In Progress';
    case 'assigned':
      return 'Department Assigned';
    case 'verified':
      return 'Report Verified';
    default:
      return 'Report Submitted';
  }
}

export function ImpactPage() {
  const [dateRange, setDateRange] = useState<TimeRange>('all');

  const {
    data: dashboard,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['public-impact-dashboard', dateRange],
    queryFn: async () =>
      (
        await api.get<AnalyticsDashboardData>('/analytics/dashboard', {
          params: { date_range: dateRange },
        })
      ).data,
  });

  const { data: publicIssues = [] } = useQuery({
    queryKey: ['public-impact-issues'],
    queryFn: async () => (await api.get<Issue[]>('/issues', { params: { limit: 30 } })).data,
  });

  const statusBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of dashboard?.by_status ?? []) {
      counts.set(row.status, (counts.get(row.status) ?? 0) + row.count);
    }

    const resolved = (counts.get('resolved') ?? 0) + (counts.get('closed') ?? 0);
    const inProgress = counts.get('in_progress') ?? 0;
    const awaiting =
      (counts.get('submitted') ?? 0) +
      (counts.get('under_review') ?? 0) +
      (counts.get('verified') ?? 0) +
      (counts.get('assigned') ?? 0) +
      (counts.get('reopened') ?? 0);
    const other = counts.get('on_hold') ?? 0;
    const eligibleTotal = resolved + inProgress + awaiting + other;

    return { resolved, inProgress, awaiting, other, eligibleTotal };
  }, [dashboard?.by_status]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#D94B4B]">
          <span>Unable to load public impact metrics right now.</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const summary = dashboard?.summary;
  const perf = dashboard?.performance;
  const { resolved, inProgress, awaiting, other, eligibleTotal } = statusBreakdown;
  const deptCount = dashboard?.by_department.length ?? 0;
  const avgHours = perf?.avg_hours ?? summary?.avg_resolution_hours ?? null;
  const resolutionRate =
    eligibleTotal > 0 ? Math.round((resolved / eligibleTotal) * 1000) / 10 : 0;

  const statusSegments = [
    {
      label: 'Resolved',
      count: resolved,
      color: 'bg-[#176B4D]',
      dot: 'bg-[#176B4D]',
    },
    {
      label: 'In Progress',
      count: inProgress,
      color: 'bg-[#3977C5]',
      dot: 'bg-[#3977C5]',
    },
    {
      label: 'Awaiting Action',
      count: awaiting,
      color: 'bg-[#D99A27]',
      dot: 'bg-[#D99A27]',
    },
    ...(other > 0
      ? [{ label: 'On Hold', count: other, color: 'bg-slate-400', dot: 'bg-slate-400' }]
      : []),
  ];

  const nonZeroCategories = (dashboard?.by_category ?? []).filter((c) => c.count > 0);
  const resolvedStories = publicIssues.filter(
    (i) => i.status === 'resolved' || i.status === 'closed',
  );

  return (
    <div className="bg-white text-[#17231E]">
      {/* 1. Impact Introduction */}
      <section className="border-b border-[#E5EBE7] bg-[#F8FAF9]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Platform Records 
          </span>
          <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
            Making Our Communities Better, One Issue at a Time.
          </h1>
          <p className="mt-3 max-w-2xl text-base text-[#68766F]">
            See how citizen participation and municipal action are helping improve our neighbourhoods.
            All figures below are aggregated directly from verified CivicFix database records.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 lg:px-8">
        {/* 2. Key Impact Statistics */}
        <section aria-labelledby="impact-overview-heading" className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2 id="impact-overview-heading" className="text-xl font-semibold text-[#17231E]">
                Key Impact Statistics
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#68766F]">
                Resolution rate counts verified resolved or closed issues out of eligible reports (excluding rejected/invalid records).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
              {TIME_RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setDateRange(r.value)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    dateRange === r.value
                      ? 'bg-[#176B4D] text-white'
                      : 'border border-[#E5EBE7] bg-white text-[#68766F] hover:text-[#17231E]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#176B4D] bg-[#F8FAF9] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#68766F]">
                <span className="truncate">Eligible Reports</span>
                <FileText className="h-4 w-4 shrink-0 text-[#176B4D]" aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-[#17231E]">
                {eligibleTotal}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#2E8B68] bg-[#F8FAF9] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#68766F]">
                <span className="truncate">Issues Resolved</span>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#176B4D]" aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-[#176B4D]">
                {resolved}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#3977C5] bg-[#F8FAF9] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#68766F]">
                <span className="truncate">In Progress</span>
                <Wrench className="h-4 w-4 shrink-0 text-[#3977C5]" aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-[#3977C5]">
                {inProgress}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#D99A27] bg-[#F8FAF9] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#68766F]">
                <span className="truncate">Awaiting Action</span>
                <Clock className="h-4 w-4 shrink-0 text-[#D99A27]" aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-[#D99A27]">
                {awaiting}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex items-center justify-between rounded-xl border border-[#E5EBE7] bg-white px-4 py-3.5">
              <div>
                <div className="text-xs font-medium text-[#68766F]">Participating Departments</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-[#17231E]">
                  {deptCount}
                </div>
              </div>
              <Building2 className="h-5 w-5 text-[#176B4D]" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#E5EBE7] bg-white px-4 py-3.5">
              <div>
                <div className="text-xs font-medium text-[#68766F]">Avg Resolution Time</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-[#17231E]">
                  {avgHours !== null ? `${avgHours}h` : 'N/A'}
                </div>
              </div>
              <Clock className="h-5 w-5 text-[#68766F]" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#E5EBE7] bg-white px-4 py-3.5">
              <div>
                <div className="text-xs font-medium text-[#68766F]">Resolution Rate</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-[#176B4D]">
                  {eligibleTotal > 0 ? `${resolutionRate}%` : 'N/A'}
                </div>
              </div>
              <Percent className="h-5 w-5 text-[#176B4D]" aria-hidden="true" />
            </div>
          </div>
        </section>

        {/* 3. Resolution Status Breakdown (Segmented Progress Bar) */}
        <section className="space-y-4 border-t border-[#E5EBE7] pt-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold text-[#17231E]">
                <Layers className="h-5 w-5 text-[#176B4D]" aria-hidden="true" />
                Resolution Status Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-[#68766F]">
                Mutually exclusive breakdown reconciling all {eligibleTotal} eligible report{eligibleTotal === 1 ? '' : 's'}.
              </p>
            </div>
          </div>

          {eligibleTotal === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No eligible reports yet"
              description="Status breakdown will appear once civic issues are submitted."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#E5EBE7]">
                {statusSegments.map((seg) => {
                  const pct = (seg.count / eligibleTotal) * 100;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={seg.label}
                      className={`${seg.color} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                      title={`${seg.label}: ${seg.count} (${Math.round(pct)}%)`}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {statusSegments.map((seg) => {
                  const pct = Math.round((seg.count / eligibleTotal) * 100);
                  return (
                    <div
                      key={seg.label}
                      className="flex items-center justify-between border-b border-[#E5EBE7] py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#17231E]">
                        <span className={`h-2.5 w-2.5 rounded-full ${seg.dot}`} />
                        {seg.label}
                      </span>
                      <span className="font-mono text-xs text-[#68766F]">
                        {seg.count} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 4. Issue Category Distribution & 5. Recent Community Activity Timeline */}
        <section className="grid grid-cols-1 gap-10 border-t border-[#E5EBE7] pt-8 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold text-[#17231E]">
                <BarChart3 className="h-5 w-5 text-[#176B4D]" aria-hidden="true" />
                Issue Category Distribution
              </h2>
              <p className="mt-0.5 text-xs text-[#68766F]">
                Ranked breakdown of reported civic issues by category.
              </p>
            </div>

            {nonZeroCategories.length === 0 ? (
              <p className="py-6 text-sm text-[#68766F]">No categorized reports yet.</p>
            ) : (
              <div className="space-y-3.5">
                {nonZeroCategories.map((cat) => {
                  const pct = eligibleTotal > 0 ? Math.round((cat.count / eligibleTotal) * 100) : 0;
                  return (
                    <div key={cat.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 font-medium text-[#17231E]">
                          <Construction className="h-4 w-4 text-[#176B4D]" aria-hidden="true" />
                          {cat.category}
                        </span>
                        <span className="font-mono text-xs text-[#68766F]">
                          {cat.count} report{cat.count === 1 ? '' : 's'} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5EBE7]">
                        <div
                          className="h-full rounded-full bg-[#176B4D]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold text-[#17231E]">
                <Activity className="h-5 w-5 text-[#176B4D]" aria-hidden="true" />
                Recent Community Activity
              </h2>
              <p className="mt-0.5 text-xs text-[#68766F]">
                Latest public-safe civic reporting and resolution milestones.
              </p>
            </div>

            {publicIssues.length === 0 ? (
              <p className="py-6 text-sm text-[#68766F]">No recent community activity recorded.</p>
            ) : (
              <div className="divide-y divide-[#E5EBE7] border-t border-b border-[#E5EBE7]">
                {publicIssues.slice(0, 5).map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.id}`}
                    className="flex items-start justify-between gap-3 py-3.5 transition-colors hover:bg-[#F8FAF9]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#176B4D]">
                          {getActivityLabel(issue.status)}
                        </span>
                        <span className="text-[#68766F]">·</span>
                        <span className="text-[#68766F]">
                          {issue.category?.name ?? 'Civic Issue'}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-sm font-medium text-[#17231E]">
                        {issue.title}
                      </p>
                      {issue.address && (
                        <p className="line-clamp-1 text-xs text-[#68766F]">{issue.address}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <StatusBadge status={issue.status} />
                      <span className="text-[11px] text-[#68766F]">
                        {new Date(issue.updated_at || issue.created_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 6. Verified Success Stories */}
        <section className="space-y-4 border-t border-[#E5EBE7] pt-8">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#17231E]">
              <Award className="h-5 w-5 text-[#176B4D]" aria-hidden="true" />
              Verified Success Stories
            </h2>
            <p className="mt-0.5 text-xs text-[#68766F]">
              Completed civic improvements backed by verified resolution records.
            </p>
          </div>

          {resolvedStories.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] px-5 py-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-[#176B4D]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#17231E]">
                  No verified completed stories yet
                </h3>
                <p className="mt-0.5 text-xs text-[#68766F]">
                  Once reported civic issues are verified and resolved with completion records, they will appear here.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {resolvedStories.slice(0, 6).map((story) => {
                const beforeImg = story.images?.find(
                  (img) => img.image_type === 'before' || img.image_type === 'report',
                );
                const afterImg = story.images?.find((img) => img.image_type === 'after');
                return (
                  <Link
                    key={story.id}
                    to={`/issues/${story.id}`}
                    className="flex flex-col justify-between rounded-xl border border-[#E5EBE7] bg-white p-5 transition-all hover:border-[#176B4D]/40 hover:shadow-sm"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 font-medium text-[#176B4D]">
                          {story.category?.name ?? 'Civic Improvement'}
                        </span>
                        <span className="text-[#68766F]">
                          {new Date(story.updated_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      <h3 className="line-clamp-2 text-base font-semibold text-[#17231E]">
                        {story.title}
                      </h3>
                      <p className="line-clamp-2 text-xs text-[#68766F]">{story.description}</p>
                      {(beforeImg || afterImg) && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {beforeImg && (
                            <img
                              src={beforeImg.public_url}
                              alt="Before repair"
                              className="h-24 w-full rounded-lg border border-[#E5EBE7] object-cover"
                            />
                          )}
                          {afterImg && (
                            <img
                              src={afterImg.public_url}
                              alt="After repair"
                              className="h-24 w-full rounded-lg border border-[#E5EBE7] object-cover"
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[#E5EBE7] pt-3 text-xs text-[#68766F]">
                      <span>{story.department?.name ?? 'Municipal Team'}</span>
                      <span className="font-medium text-[#176B4D]">View Details →</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* 8. Participating Departments (Public-Safe Aggregate) */}
        {(dashboard?.by_department ?? []).length > 0 && (
          <section className="space-y-4 border-t border-[#E5EBE7] pt-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-semibold text-[#17231E]">
                  <Building2 className="h-5 w-5 shrink-0 text-[#176B4D]" aria-hidden="true" />
                  Participating Departments
                </h2>
                <p className="mt-0.5 text-xs text-[#68766F]">
                  Publicly reported issues handled by municipal departments.
                </p>
              </div>
              <Link
                to="/departments"
                className="shrink-0 whitespace-nowrap text-xs font-medium text-[#176B4D] hover:underline"
              >
                Department Directory →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {dashboard!.by_department.map((dept) => (
                <div
                  key={dept.department}
                  className="flex items-center justify-between rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] px-4 py-3.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#17231E]">{dept.department}</div>
                    <div className="mt-0.5 text-xs text-[#68766F]">
                      {dept.total} public report{dept.total === 1 ? '' : 's'} handled
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-[#176B4D]">{dept.resolved}</div>
                    <div className="text-[11px] text-[#68766F]">verified</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
