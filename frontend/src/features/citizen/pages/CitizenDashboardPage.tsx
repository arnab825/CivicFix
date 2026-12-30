import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  FilePlus2,
  Inbox,
  Search,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { Issue } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useRealtimeIssues } from '@/hooks/useRealtimeIssues';

type CitizenTab = 'all' | 'pending' | 'active' | 'resolved';

export function DashboardPage() {
  useRealtimeIssues();
  const navigate = useNavigate();
  const { profile } = useAuthStore();
  const [tab, setTab] = useState<CitizenTab>('all');
  const [search, setSearch] = useState('');
  const [reviewIssue, setReviewIssue] = useState<Issue | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const {
    data: issues = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['my-issues', profile?.id],
    queryFn: async () => (await api.get<Issue[]>('/issues', { params: { mine: true } })).data,
  });

  const feedbackMutation = useMutation({
    mutationFn: async () => {
      if (!reviewIssue) return;
      return api.post(`/issues/${reviewIssue.id}/feedback`, { rating, comment });
    },
    onSuccess: () => {
      toast.success('Thank you! Your review has been submitted.');
      setReviewIssue(null);
      setComment('');
      setRating(5);
    },
    onError: () => {
      toast.error('Unable to submit review. You may have already reviewed this issue.');
    },
  });

  const pendingCount = issues.filter(
    (i) => i.status === 'submitted' || i.status === 'under_review' || i.status === 'verified',
  ).length;
  const activeCount = issues.filter(
    (i) => i.status === 'assigned' || i.status === 'in_progress',
  ).length;
  const resolvedCount = issues.filter(
    (i) => i.status === 'resolved' || i.status === 'closed',
  ).length;

  const q = search.trim().toLowerCase();
  const filteredIssues = issues.filter((i) => {
    if (tab === 'pending' && !['submitted', 'under_review', 'verified'].includes(i.status)) {
      return false;
    }
    if (tab === 'active' && !['assigned', 'in_progress'].includes(i.status)) {
      return false;
    }
    if (tab === 'resolved' && !['resolved', 'closed'].includes(i.status)) {
      return false;
    }
    if (q) {
      return (
        i.report_code.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        (i.address ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[#E5EBE7] pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            My Reports
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            View your submitted civic complaints, responsible municipal departments, and live resolution status.
          </p>
        </div>
        <Link
          to="/report"
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2E8B68] sm:self-auto"
        >
          <FilePlus2 className="h-4 w-4" />
          Report an Issue
        </Link>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : isError ? (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
          <span>Failed to load your reports.</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-md border border-[#E5EBE7] bg-white px-3 py-1 font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            Retry
          </button>
        </div>
      ) : issues.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No reports yet"
          description="Submit your first civic issue report to help improve your neighborhood."
          action={
            <Link
              to="/report"
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white"
            >
              Report an Issue
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          <div className="flex flex-col justify-between gap-2.5 border-b border-[#E5EBE7] px-4 py-3 sm:flex-row sm:items-center">
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-1 sm:inline-flex sm:flex-wrap">
              {(
                [
                  { id: 'all', label: `All (${issues.length})` },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                  { id: 'active', label: `In Progress (${activeCount})` },
                  { id: 'resolved', label: `Resolved (${resolvedCount})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    tab === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#68766F]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by code, title, address..."
                className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-[#E5EBE7] md:hidden">
            {filteredIssues.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#68766F]">
                No reports match the current filter.
              </p>
            ) : (
              filteredIssues.slice(0, 20).map((issue) => {
                const thumb = issue.images?.[0]?.public_url;
                const canRate = issue.status === 'resolved' || issue.status === 'closed';
                return (
                  <div key={issue.id} className="space-y-2.5 p-3.5">
                    <div className="flex items-start gap-2.5">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={issue.title}
                          className="h-10 w-10 shrink-0 rounded-md border border-[#E5EBE7] object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/issues/${issue.id}`}
                            className="font-mono text-[11px] font-medium text-[#176B4D] hover:underline"
                          >
                            {issue.report_code}
                          </Link>
                          <span className="text-[11px] text-[#68766F]">
                            {new Date(issue.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <Link
                          to={`/issues/${issue.id}`}
                          className="mt-0.5 block line-clamp-2 text-xs font-semibold text-[#17231E] hover:text-[#176B4D]"
                        >
                          {issue.title}
                        </Link>
                        <p className="mt-0.5 truncate text-[11px] text-[#68766F]">
                          {issue.category?.name ?? 'Civic Issue'}
                          {issue.department?.name ? ` · ${issue.department.name}` : ' · Pending Routing'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <PriorityBadge severity={issue.severity} />
                        <StatusBadge status={issue.status} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/issues/${issue.id}`}
                          className="rounded-md border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                        >
                          View Details
                        </Link>
                        <Link
                          to={`/track?id=${issue.id}`}
                          className="rounded-md border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                        >
                          Track
                        </Link>
                        {canRate && (
                          <button
                            type="button"
                            onClick={() => setReviewIssue(issue)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-[11px] font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                          >
                            <Star className="h-3 w-3" />
                            Rate
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
                <tr>
                  <th className="px-3.5 py-2.5">Code</th>
                  <th className="px-3.5 py-2.5">Report</th>
                  <th className="px-3.5 py-2.5">Department</th>
                  <th className="px-3.5 py-2.5">Severity</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Submitted</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE7]">
                {filteredIssues.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#68766F]">
                      No reports match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredIssues.slice(0, 20).map((issue) => {
                    const thumb = issue.images?.[0]?.public_url;
                    const canRate = issue.status === 'resolved' || issue.status === 'closed';
                    return (
                      <tr
                        key={issue.id}
                        onClick={() => navigate(`/issues/${issue.id}`)}
                        className="cursor-pointer transition-colors hover:bg-[#F8FAF9]"
                      >
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] font-medium text-[#176B4D]">
                          <Link to={`/issues/${issue.id}`} className="hover:underline">
                            {issue.report_code}
                          </Link>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={issue.title}
                                className="h-8 w-8 shrink-0 rounded-md border border-[#E5EBE7] object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <Link
                                to={`/issues/${issue.id}`}
                                className="line-clamp-1 text-xs font-semibold text-[#17231E] hover:text-[#176B4D] hover:underline"
                              >
                                {issue.title}
                              </Link>
                              <div className="line-clamp-1 text-[11px] text-[#68766F]">
                                {issue.category?.name ?? 'Civic Issue'}
                                {issue.address ? ` · ${issue.address}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-[11px] text-[#17231E]">
                          {issue.department?.name ?? (
                            <span className="text-[#68766F]">Pending routing</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5">
                          <PriorityBadge severity={issue.severity} />
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5">
                          <StatusBadge status={issue.status} />
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-[11px] text-[#68766F]">
                          {new Date(issue.created_at).toLocaleDateString()}
                        </td>
                        <td
                          className="whitespace-nowrap px-3.5 py-2.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              to={`/issues/${issue.id}`}
                              className="rounded-md border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                            >
                              View Details
                            </Link>
                            <Link
                              to={`/track?id=${issue.id}`}
                              className="rounded-md border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                            >
                              Track
                            </Link>
                            {canRate && (
                              <button
                                type="button"
                                onClick={() => setReviewIssue(issue)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-[11px] font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                              >
                                <Star className="h-3 w-3" />
                                Rate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reviewIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#17231E]">
                Review Resolution ({reviewIssue.report_code})
              </h2>
              <button
                type="button"
                onClick={() => setReviewIssue(null)}
                aria-label="Close review modal"
                className="rounded-lg p-1 text-[#68766F] hover:bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#68766F]">{reviewIssue.title}</p>

            <div className="mt-3 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-1"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= rating ? 'fill-[#D99A27] text-[#D99A27]' : 'text-[#E5EBE7]'
                    }`}
                  />
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your feedback on how this issue was resolved..."
              className="mt-3 w-full rounded-lg border border-[#E5EBE7] p-2.5 text-xs focus:border-[#176B4D] focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewIssue(null)}
                className="rounded-lg border border-[#E5EBE7] px-3.5 py-1.5 text-xs font-medium text-[#17231E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={feedbackMutation.isPending}
                onClick={() => feedbackMutation.mutate()}
                className="rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                {feedbackMutation.isPending ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
