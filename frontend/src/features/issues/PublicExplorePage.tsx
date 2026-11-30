import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, FileText, MapPin, RotateCcw, Search } from 'lucide-react';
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
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<IssueCategory[]>('/categories')).data,
  });

  const { data: summary } = useQuery({
    queryKey: ['analytics-summary'],
    queryFn: async () => (await api.get<AnalyticsSummary>('/analytics/summary')).data,
  });

  const { data: issues = [], isLoading } = useQuery({
    queryKey: ['public-issues', search, statusFilter, severityFilter, categoryFilter],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      if (categoryFilter) params.category_id = categoryFilter;
      return (await api.get<Issue[]>('/issues', { params })).data;
    },
  });

  return (
    <div className="space-y-6">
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

      {/* Interactive Map */}
      <MapPanel issues={issues} height="400px" />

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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {issues.map((issue) => (
            <div
              key={issue.id}
              className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs transition-colors hover:border-[#2E8B68]/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs text-[#68766F]">{issue.report_code}</span>
                  <h3 className="mt-0.5 text-base font-semibold text-[#17231E]">{issue.title}</h3>
                </div>
                <StatusBadge status={issue.status} />
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-[#68766F]">{issue.description}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EBE7] pt-3">
                <div className="flex items-center gap-2">
                  <PriorityBadge severity={issue.severity} />
                  {issue.category && (
                    <span className="text-xs font-medium text-[#68766F]">
                      {issue.category.name}
                    </span>
                  )}
                </div>
                {issue.address && (
                  <span className="truncate text-xs text-[#68766F]">{issue.address}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
