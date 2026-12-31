import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Clock, FileText, MapPin, RotateCcw, Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { AnalyticsSummary, Issue, IssueCategory } from '@/types';
import { MapPanel } from '@/components/map/MapPanel';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useRealtimeIssues } from '@/hooks/useRealtimeIssues';

export function PublicExplorePage() {
  useRealtimeIssues();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category') ?? '');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [focusedIssueId, setFocusedIssueId] = useState<string | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<IssueCategory[]>('/categories')).data,
  });

  const { data: summary } = useQuery({
    queryKey: ['analytics-summary'],
    queryFn: async () => (await api.get<AnalyticsSummary>('/analytics/summary')).data,
  });

  const { data: issues = [], isLoading } = useQuery({
    queryKey: ['public-issues', search, statusFilter, severityFilter, categoryFilter, visibleLimit],
    queryFn: async () => {
      const params: Record<string, string> = { limit: String(visibleLimit) };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      if (categoryFilter) params.category_id = categoryFilter;
      return (await api.get<Issue[]>('/issues', { params })).data;
    },
  });

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Explore Community Issues
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Discover reported infrastructure problems around your community, explore their locations
          and check their current resolution status.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Reports"
          value={summary?.total_issues ?? '—'}
          icon={FileText}
          accent="blue"
        />
        <StatCard
          title="Pending Review"
          value={summary?.pending_issues ?? '—'}
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="In Progress"
          value={summary?.in_progress_issues ?? '—'}
          icon={MapPin}
          accent="blue"
        />
        <StatCard
          title="Resolved"
          value={summary?.resolved_issues ?? '—'}
          icon={CheckCircle2}
          accent="green"
        />
      </div>

      {/* Filters with Visible Labels */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5EBE7] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="explore-search" className="block text-xs font-medium text-[#68766F]">
            Search Issues
          </label>
          <div className="relative mt-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
            <input
              id="explore-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, code, or address..."
              className="w-full rounded-lg border border-[#E5EBE7] py-2 pl-9 pr-3 text-sm focus:border-[#176B4D] focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="explore-category" className="block text-xs font-medium text-[#68766F]">
            Filter by Category
          </label>
          <select
            id="explore-category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E]"
          >
            <option value="">All Categories</option>
            {categories.map((c) => {
              const sym: Record<string, string> = {
                'road-damage': '🛣️',
                'garbage-and-waste': '🗑️',
                'streetlight-problems': '💡',
                'water-leakage': '💧',
                'drainage-problems': '🌊',
                'public-infrastructure': '🏛️',
                sanitation: '✨',
                other: '📌',
              };
              return (
                <option key={c.id} value={c.id}>
                  {sym[c.slug] ?? '📌'} {c.name}
                </option>
              );
            })}
          </select>
        </div>
        <div>
          <label htmlFor="explore-status" className="block text-xs font-medium text-[#68766F]">
            Filter by Status
          </label>
          <select
            id="explore-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E]"
          >
            <option value="">All Statuses</option>
            <option value="submitted">⚪ Submitted</option>
            <option value="verified">🛡️ Verified</option>
            <option value="assigned">👤 Assigned</option>
            <option value="in_progress">🔧 In Progress</option>
            <option value="resolved">✅ Resolved</option>
          </select>
        </div>
        <div>
          <label htmlFor="explore-severity" className="block text-xs font-medium text-[#68766F]">
            Filter by Severity
          </label>
          <select
            id="explore-severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E]"
          >
            <option value="">All Severities</option>
            <option value="low">🟢 Low</option>
            <option value="medium">🔵 Medium</option>
            <option value="high">🟠 High</option>
            <option value="critical">🔴 Critical</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('');
              setStatusFilter('');
              setSeverityFilter('');
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-sm font-medium text-[#17231E] hover:bg-[#E8F1EC]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Filters
          </button>
        </div>
      </div>

      {/* Active Filter Chips */}
      {(search || categoryFilter || statusFilter || severityFilter) && (
        <div className="flex flex-wrap items-center gap-2">
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EBE7] bg-white px-3 py-1 text-xs font-medium text-[#17231E] hover:border-[#176B4D]"
            >
              Search: &ldquo;{search}&rdquo; <span aria-hidden="true">×</span>
            </button>
          )}
          {categoryFilter && (
            <button
              type="button"
              onClick={() => setCategoryFilter('')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EBE7] bg-white px-3 py-1 text-xs font-medium text-[#17231E] hover:border-[#176B4D]"
            >
              Category: {categories.find((c) => c.id === categoryFilter)?.name ?? 'Selected'}{' '}
              <span aria-hidden="true">×</span>
            </button>
          )}
          {statusFilter && (
            <button
              type="button"
              onClick={() => setStatusFilter('')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EBE7] bg-white px-3 py-1 text-xs font-medium text-[#17231E] hover:border-[#176B4D]"
            >
              Status: {statusFilter.replace('_', ' ')} <span aria-hidden="true">×</span>
            </button>
          )}
          {severityFilter && (
            <button
              type="button"
              onClick={() => setSeverityFilter('')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EBE7] bg-white px-3 py-1 text-xs font-medium text-[#17231E] hover:border-[#176B4D]"
            >
              Severity: {severityFilter} <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
      )}

      {/* Interactive Map */}
      <MapPanel
        issues={issues}
        height="400px"
        center={(() => {
          const focused = issues.find((i) => i.id === focusedIssueId);
          return focused ? [focused.latitude, focused.longitude] : undefined;
        })()}
      />

      {/* Issue List */}
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : issues.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No issues found"
          description="Try adjusting your search or filter criteria."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#68766F]">
            <span>Showing {issues.length} community report{issues.length === 1 ? '' : 's'}</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {issues.map((issue) => {
              const thumb = issue.images?.[0]?.public_url;
              return (
                <Link
                  key={issue.id}
                  to={`/issues/${issue.id}`}
                  onMouseEnter={() => setFocusedIssueId(issue.id)}
                  onFocus={() => setFocusedIssueId(issue.id)}
                  className={`group flex flex-col justify-between rounded-xl border bg-white p-5 shadow-2xs transition-all hover:border-[#176B4D]/40 hover:shadow-md ${
                    focusedIssueId === issue.id ? 'border-[#176B4D]/50 ring-1 ring-[#176B4D]/15' : 'border-[#E5EBE7]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-mono text-xs text-[#176B4D]">{issue.report_code}</span>
                        <h3 className="mt-0.5 line-clamp-2 text-base font-semibold text-[#17231E] group-hover:text-[#176B4D]">
                          {issue.title}
                        </h3>
                      </div>
                      <StatusBadge status={issue.status} />
                    </div>

                    <p className="mt-2 line-clamp-2 text-sm text-[#68766F]">{issue.description}</p>

                    {thumb ? (
                      <div className="mt-3 overflow-hidden rounded-lg border border-[#E5EBE7]">
                        <img
                          src={thumb}
                          alt={issue.title}
                          className="h-36 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </div>
                    ) : (
                      <div className="mt-3 flex h-36 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#E5EBE7] bg-[#F8FAF9] px-4 text-center">
                        <MapPin className="h-5 w-5 text-[#176B4D]/70" aria-hidden="true" />
                        <span className="text-xs font-medium text-[#68766F]">
                          No photo submitted · Location pinned on map
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-3 border-t border-[#E5EBE7] pt-3">
                    {issue.reporter && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {issue.reporter.avatar_url ? (
                            <img
                              src={issue.reporter.avatar_url}
                              alt={issue.reporter.full_name}
                              referrerPolicy="no-referrer"
                              className="h-6 w-6 shrink-0 rounded-full object-cover border border-[#E5EBE7]"
                            />
                          ) : (
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-[10px] font-semibold text-[#176B4D]">
                              {issue.reporter.full_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="truncate text-xs font-medium text-[#17231E]">
                            {issue.reporter.full_name}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#68766F]">
                          {new Date(issue.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PriorityBadge severity={issue.severity} />
                        {issue.category && (
                          <span className="text-xs font-medium text-[#68766F]">
                            {issue.category.name}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#176B4D] group-hover:underline">
                        View
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>

                    {issue.address && (
                      <div className="flex items-center gap-1 text-xs text-[#68766F]">
                        <MapPin className="h-3 w-3 shrink-0 text-[#176B4D]" />
                        <span className="truncate">{issue.address}</span>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
          {issues.length >= visibleLimit && visibleLimit < 200 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => Math.min(200, prev + 24))}
                className="rounded-lg border border-[#E5EBE7] bg-white px-5 py-2 text-xs font-semibold text-[#176B4D] shadow-2xs hover:bg-[#E8F1EC]"
              >
                Load More Reports
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
