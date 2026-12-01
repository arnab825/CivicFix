import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, FilePlus2, FileText, Inbox, Star, Wrench, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { Issue } from '@/types';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useRealtimeIssues } from '@/hooks/useRealtimeIssues';

export function DashboardPage() {
  useRealtimeIssues();
  const { profile } = useAuthStore();
  const [reviewIssue, setReviewIssue] = useState<Issue | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const { data: issues = [], isLoading } = useQuery({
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Welcome back, {profile?.full_name ?? 'Citizen'}
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Track your submitted civic reports and stay updated on resolution progress.
          </p>
        </div>
        <Link
          to="/report"
          className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2E8B68]"
        >
          <FilePlus2 className="h-4 w-4" />
          New Issue Report
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="My Reports" value={issues.length} icon={FileText} accent="blue" />
        <StatCard title="Pending Review" value={pendingCount} icon={Clock} accent="amber" />
        <StatCard title="Being Fixed" value={activeCount} icon={Wrench} accent="blue" />
        <StatCard title="Resolved" value={resolvedCount} icon={CheckCircle2} accent="green" />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : issues.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No reports yet"
          description="Submit your first civic issue report to help improve your neighborhood."
          action={
            <Link
              to="/report"
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
            >
              Report an Issue
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {issues.slice(0, 15).map((issue) => (
                <tr key={issue.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3 font-mono text-xs text-[#176B4D]">
                    <Link to={`/issues/${issue.id}`} className="hover:underline">
                      {issue.report_code}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium text-[#17231E]">
                    <Link to={`/issues/${issue.id}`} className="hover:text-[#176B4D] hover:underline">
                      {issue.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <PriorityBadge severity={issue.severity} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={issue.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-[#68766F]">
                    {new Date(issue.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {(issue.status === 'resolved' || issue.status === 'closed') && (
                      <button
                        type="button"
                        onClick={() => setReviewIssue(issue)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                      >
                        <Star className="h-3 w-3" />
                        Rate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reviewIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#17231E]">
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

            <div className="mt-4 flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-1"
                >
                  <Star
                    className={`h-6 w-6 ${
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
              className="mt-4 w-full rounded-lg border border-[#E5EBE7] p-3 text-sm focus:border-[#176B4D] focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewIssue(null)}
                className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-xs font-medium text-[#17231E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={feedbackMutation.isPending}
                onClick={() => feedbackMutation.mutate()}
                className="rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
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
