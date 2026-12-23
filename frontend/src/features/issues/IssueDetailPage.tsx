import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  MapPin,
  MessageSquare,
  Send,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { Issue } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { MapPanel } from '@/components/map/MapPanel';
import { IssueTimeline } from '@/components/issues/IssueTimeline';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface ReactionSummary {
  counts: { support: number; urgent: number; affecting_me: number };
  total: number;
  my_reactions: string[];
}

const REACTION_OPTIONS = [
  { key: 'support', label: 'Support', icon: ThumbsUp },
  { key: 'urgent', label: 'Needs Urgent Fix', icon: AlertTriangle },
  { key: 'affecting_me', label: 'Affects Me Too', icon: Users },
] as const;

export function IssueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuthStore();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState('');

  const { data: issue, isLoading, isError } = useQuery({
    queryKey: ['issue-detail', id],
    queryFn: async () => (await api.get<Issue>(`/issues/${id}`)).data,
    enabled: Boolean(id),
  });

  const { data: reactions } = useQuery({
    queryKey: ['issue-reactions', id],
    queryFn: async () => (await api.get<ReactionSummary>(`/issues/${id}/reactions`)).data,
    enabled: Boolean(id),
  });

  const reactionMutation = useMutation({
    mutationFn: async (reaction_type: string) =>
      (await api.post<ReactionSummary>(`/issues/${id}/reactions`, { reaction_type })).data,
    onSuccess: (updated) => {
      queryClient.setQueryData(['issue-reactions', id], updated);
    },
    onError: () => toast.error('Sign in to react to community reports.'),
  });

  const commentMutation = useMutation({
    mutationFn: async () =>
      api.post(`/issues/${id}/comments`, { content: commentText.trim(), is_internal: false }),
    onSuccess: () => {
      setCommentText('');
      toast.success('Comment posted.');
      queryClient.invalidateQueries({ queryKey: ['issue-detail', id] });
    },
    onError: () => toast.error('Failed to post comment.'),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (isError || !issue) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-[#17231E]">Issue not found</h1>
        <p className="mt-2 text-sm text-[#68766F]">
          The requested issue could not be loaded or does not exist.
        </p>
        <Link
          to="/issues"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Issue Explorer
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/issues"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#68766F] hover:text-[#176B4D]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Public Issues
      </Link>

      <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs font-medium text-[#68766F]">
            {issue.report_code}
          </span>
          <div className="flex items-center gap-2">
            <PriorityBadge severity={issue.severity} />
            <StatusBadge status={issue.status} />
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#17231E] sm:text-3xl">
          {issue.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#68766F]">
          {issue.reporter && (
            <span className="inline-flex items-center gap-2 font-medium text-[#17231E]">
              {issue.reporter.avatar_url ? (
                <img
                  src={issue.reporter.avatar_url}
                  alt={issue.reporter.full_name}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded-full object-cover border border-[#E5EBE7]"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#E8F1EC] text-[10px] font-semibold text-[#176B4D]">
                  {issue.reporter.full_name.charAt(0).toUpperCase()}
                </span>
              )}
              <span>{issue.reporter.full_name}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            Reported {new Date(issue.created_at).toLocaleDateString()}
          </span>
          {issue.address && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {issue.address}
            </span>
          )}
          {issue.category && (
            <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 font-medium text-[#176B4D]">
              {issue.category.name}
            </span>
          )}
          {issue.department ? (
            <Link
              to="/departments"
              className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] bg-[#F8FAF9] px-2 py-0.5 font-medium text-[#17231E] hover:border-[#176B4D] hover:text-[#176B4D]"
            >
              <Building2 className="h-3 w-3 text-[#176B4D]" />
              Routed: {issue.department.name}
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-[#D99A27]">
              <Building2 className="h-3 w-3" />
              Pending Department Routing
            </span>
          )}
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#17231E]">{issue.description}</p>

        {/* Community Reactions */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#E5EBE7] pt-4">
          {REACTION_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = reactions?.my_reactions.includes(opt.key) ?? false;
            const count = reactions?.counts[opt.key] ?? 0;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={reactionMutation.isPending}
                onClick={() => {
                  if (!profile) {
                    toast.info('Please sign in to react to community reports.');
                    return;
                  }
                  reactionMutation.mutate(opt.key);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#176B4D] bg-[#E8F1EC] text-[#176B4D]'
                    : 'border-[#E5EBE7] bg-[#F8FAF9] text-[#17231E] hover:border-[#176B4D]/40'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
                <span className="rounded-full bg-white px-1.5 py-0.2 text-[11px] font-semibold text-[#176B4D]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {issue.images && issue.images.length > 0 && (
          <div className="mt-6 border-t border-[#E5EBE7] pt-5">
            <h2 className="text-sm font-semibold text-[#17231E]">
              Uploaded Evidence ({issue.images.length})
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {issue.images.map((img) => (
                <a
                  key={img.id}
                  href={img.public_url}
                  target="_blank"
                  rel="noreferrer"
                  className="group overflow-hidden rounded-xl border border-[#E5EBE7] bg-[#F8FAF9]"
                >
                  <img
                    src={img.public_url}
                    alt={issue.title}
                    className="h-36 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-[#17231E]">Location</h2>
          <MapPanel
            issues={[issue]}
            center={[issue.latitude, issue.longitude]}
            zoom={15}
            height="320px"
          />
        </div>

        <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
          <h2 className="mb-4 text-lg font-semibold text-[#17231E]">Status Timeline</h2>
          <IssueTimeline history={issue.status_history ?? []} />
        </div>
      </div>

      {/* Community Comments & Discussion */}
      <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#176B4D]" />
            <h2 className="text-lg font-semibold text-[#17231E]">
              Community Discussion ({(issue.comments ?? []).length})
            </h2>
          </div>
        </div>

        {profile ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!commentText.trim()) return;
              commentMutation.mutate();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Share an update, safety note, or local observation..."
              className="min-w-0 flex-1 rounded-lg border border-[#E5EBE7] px-3.5 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
            <button
              type="submit"
              disabled={commentMutation.isPending || !commentText.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Post Comment
            </button>
          </form>
        ) : (
          <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-4 py-3 text-xs text-[#68766F]">
            <Link to="/login" className="font-semibold text-[#176B4D] hover:underline">
              Sign in
            </Link>{' '}
            to react or join the community discussion on this issue.
          </div>
        )}

        <div className="space-y-3">
          {(issue.comments ?? []).length === 0 ? (
            <p className="text-xs text-[#68766F]">
              No community comments yet. Be the first to share an update.
            </p>
          ) : (
            (issue.comments ?? []).map((c) => (
              <div key={c.id} className="rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {c.author?.avatar_url ? (
                      <img
                        src={c.author.avatar_url}
                        alt={c.author.full_name}
                        referrerPolicy="no-referrer"
                        className="h-6 w-6 rounded-full object-cover border border-[#E5EBE7]"
                      />
                    ) : (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F1EC] text-[10px] font-semibold text-[#176B4D]">
                        {(c.author?.full_name ?? 'C').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="text-xs font-semibold text-[#17231E]">
                      {c.author?.full_name ?? 'Community Member'}
                    </span>
                    {c.author?.role && c.author.role !== 'citizen' && (
                      <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10px] font-medium capitalize text-[#176B4D]">
                        {c.author.role.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#68766F]">
                    {new Date(c.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#17231E]">{c.content}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
