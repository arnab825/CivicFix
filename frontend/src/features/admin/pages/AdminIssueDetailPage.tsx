import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  GitBranch,
  GitMerge,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Issue, IssueComment, IssueStatusHistory } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { MapPanel } from '@/components/map/MapPanel';
import { IssueTimeline } from '@/components/issues/IssueTimeline';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface IssueDetail extends Issue {
  status_history?: IssueStatusHistory[];
  comments?: IssueComment[];
}

export function AdminIssueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [commentText, setCommentText] = useState('');
  const [isInternal, setIsInternal] = useState(true);
  const [moderationNotes, setModerationNotes] = useState('');

  const { data: issue, isLoading, isError } = useQuery({
    queryKey: ['admin-issue-detail', id],
    queryFn: async () => (await api.get<IssueDetail>(`/issues/${id}`)).data,
    enabled: Boolean(id),
  });

  const { data: coordInfo } = useQuery({
    queryKey: ['issue-coordinations', id],
    queryFn: async () =>
      (
        await api.get<{
          ward_name: string | null;
          primary_department_name?: string | null;
          primary_worker_name?: string | null;
          coordinations: {
            id: string;
            department_name: string;
            role_type: string;
            task_description: string;
            status: string;
            assigned_worker_name?: string | null;
            deadline?: string | null;
          }[];
        }>(`/issues/${id}/coordinations`)
      ).data,
    enabled: Boolean(id),
  });

  const { data: duplicateCandidates = [] } = useQuery({
    queryKey: ['admin-issue-duplicates', id],
    queryFn: async () =>
      (
        await api.post<
          {
            issue_id: string;
            report_code: string;
            title: string;
            translated_title?: string | null;
            detected_language?: string | null;
            category_slug?: string | null;
            category_name?: string | null;
            status?: string | null;
            similarity_score: number;
            distance_km: number;
            match_reason?: string;
          }[]
        >('/ml/duplicates', {
          text: `${issue?.title ?? ''} ${issue?.description ?? ''}`,
          latitude: issue?.latitude ?? 0,
          longitude: issue?.longitude ?? 0,
          category_slug: issue?.category?.slug,
        })
      ).data.filter((d) => d.issue_id !== id),
    enabled: Boolean(issue?.title && issue?.description),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-issue-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['admin-issues'] });
  };

  const transitionMutation = useMutation({
    mutationFn: async (status: string) =>
      api.patch(`/issues/${id}/status`, { status, note: `Updated by admin to ${status}` }),
    onSuccess: () => {
      toast.success('Issue status updated.');
      refresh();
    },
    onError: () => toast.error('Failed to update status.'),
  });

  const commentMutation = useMutation({
    mutationFn: async () =>
      api.post(`/issues/${id}/comments`, {
        content: commentText.trim(),
        is_internal: isInternal,
      }),
    onSuccess: () => {
      toast.success('Note added.');
      setCommentText('');
      refresh();
    },
    onError: () => toast.error('Failed to post note.'),
  });

  const moderationMutation = useMutation({
    mutationFn: async (action: 'mark_legitimate' | 'confirm_spam' | 'dismiss_flag') =>
      api.post(`/issues/${id}/moderation`, {
        action,
        notes: moderationNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Moderation decision saved.');
      setModerationNotes('');
      refresh();
    },
    onError: () => toast.error('Failed to save moderation decision.'),
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  if (isError || !issue) {
    return (
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-[#17231E]">Issue not found</h1>
        <Link
          to="/admin/triage"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin Triage
        </Link>
      </div>
    );
  }

  const beforePhotos = (issue.images ?? []).filter((img) => img.image_type !== 'after');
  const afterPhotos = (issue.images ?? []).filter((img) => img.image_type === 'after');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/triage"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#68766F] hover:text-[#176B4D]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin Triage
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {(issue.status === 'submitted' || issue.status === 'under_review') && (
            <>
              <button
                type="button"
                disabled={transitionMutation.isPending}
                onClick={() => transitionMutation.mutate('verified')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Verify
              </button>
              <button
                type="button"
                disabled={transitionMutation.isPending}
                onClick={() => transitionMutation.mutate('rejected')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3.5 py-2 text-xs font-medium text-[#D94B4B] hover:bg-[#D94B4B] hover:text-white disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </button>
            </>
          )}
          {(issue.status === 'assigned' || issue.status === 'in_progress') && (
            <button
              type="button"
              disabled={transitionMutation.isPending}
              onClick={() => transitionMutation.mutate('resolved')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Resolved
            </button>
          )}
          {issue.status === 'resolved' && (
            <button
              type="button"
              disabled={transitionMutation.isPending}
              onClick={() => transitionMutation.mutate('closed')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Close Issue
            </button>
          )}
        </div>
      </div>

      {/* Issue Summary */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs font-medium text-[#68766F]">{issue.report_code}</span>
          <div className="flex items-center gap-2">
            <PriorityBadge severity={issue.severity} />
            <StatusBadge status={issue.status} />
          </div>
        </div>
        <h1 className="mt-3 text-xl font-bold text-[#17231E] sm:text-2xl">{issue.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#68766F]">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            Reported {new Date(issue.created_at).toLocaleDateString()}
          </span>
          {issue.address && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#176B4D]" />
              {issue.address}
            </span>
          )}
          {issue.category && (
            <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 font-medium text-[#176B4D]">
              {issue.category.name}
            </span>
          )}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[#17231E]">{issue.description}</p>

        {/* Multilingual NLP Intelligence */}
        <div className="mt-5 rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#176B4D]">
              Multilingual NLP Analysis
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-md border border-[#E5EBE7] bg-white px-2 py-0.5 font-medium text-[#17231E]">
                Language: {(issue.detected_language || issue.preferred_language || 'en').toUpperCase()}
                {issue.language_confidence != null ? ` (${Math.round(issue.language_confidence * 100)}%)` : ''}
              </span>
              {issue.is_code_switched && (
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-[#D99A27]">
                  Mixed / Code-Switched
                </span>
              )}
              <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 font-medium text-[#176B4D]">
                NLP: {issue.nlp_status || 'pending'}
              </span>
            </div>
          </div>

          {issue.translated_description && issue.translated_description !== issue.description && (
            <div className="mt-3 rounded-lg border border-[#E5EBE7] bg-white p-3">
              <p className="text-[11px] font-semibold text-[#68766F]">English Translation (Admin View)</p>
              {issue.translated_title && issue.translated_title !== issue.title && (
                <p className="mt-1 text-xs font-semibold text-[#17231E]">{issue.translated_title}</p>
              )}
              <p className="mt-1 text-xs leading-relaxed text-[#17231E]">
                {issue.translated_description}
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#68766F]">
            <span>
              Predicted Category:{' '}
              <strong className="text-[#17231E]">
                {issue.predicted_category_slug || issue.category?.slug || '—'}
              </strong>
              {issue.classification_confidence != null && (
                <span> ({Math.round(issue.classification_confidence * 100)}% confidence)</span>
              )}
            </span>
            {issue.nlp_model_version && (
              <span className="truncate font-mono text-[11px]">Model: {issue.nlp_model_version}</span>
            )}
          </div>
        </div>
      </div>

      {/* Independent Duplicate Detection & Moderation Review Sections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. Duplicate Detection */}
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#17231E]">A. Semantic Duplicate Detection</h2>
            <span className="rounded-md bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#68766F] border border-[#E5EBE7]">
              {duplicateCandidates.length} candidate(s)
            </span>
          </div>
          {duplicateCandidates.length === 0 ? (
            <p className="mt-3 text-xs text-[#68766F]">
              No similar civic complaints detected within 2 km.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {duplicateCandidates.map((dup) => (
                <div
                  key={dup.issue_id}
                  className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/admin/issues/${dup.issue_id}`}
                      className="font-semibold text-[#176B4D] hover:underline"
                    >
                      <span className="font-mono">{dup.report_code}</span> — {dup.title}
                    </Link>
                    <span className="font-medium text-[#17231E]">
                      {Math.round(dup.similarity_score * 100)}% similar
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#68766F]">
                    {(dup.category_name || dup.category_slug) && (
                      <span className="rounded bg-[#E8F1EC] px-1.5 py-0.5 font-medium text-[#176B4D]">
                        {dup.category_name || dup.category_slug}
                      </span>
                    )}
                    {dup.status && (
                      <span className="rounded bg-white px-1.5 py-0.5 capitalize border border-[#E5EBE7]">
                        {dup.status.replace('_', ' ')}
                      </span>
                    )}
                    <span>{dup.distance_km} km away</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* B. Moderation Review */}
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#17231E]">B. Moderation Review</h2>
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                issue.moderation_status === 'flagged'
                  ? 'bg-amber-50 text-[#D99A27] border border-amber-200'
                  : issue.moderation_status === 'confirmed_spam'
                    ? 'bg-red-50 text-[#D94B4B] border border-red-200'
                    : 'bg-[#E8F1EC] text-[#176B4D]'
              }`}
            >
              {(issue.moderation_status || 'clean').replace('_', ' ')}
            </span>
          </div>

          <div className="mt-3 space-y-2 text-xs text-[#68766F]">
            <p>
              <strong className="text-[#17231E]">Flag Reason:</strong>{' '}
              {issue.moderation_reason || 'No spam or abuse flags detected.'}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                <strong className="text-[#17231E]">Model Confidence:</strong>{' '}
                {issue.moderation_confidence != null
                  ? `${Math.round(issue.moderation_confidence * 100)}%`
                  : '—'}
              </span>
              <span>
                <strong className="text-[#17231E]">Detected Language:</strong>{' '}
                {(issue.detected_language || issue.preferred_language || 'en').toUpperCase()}
              </span>
            </div>
            {issue.moderation_reviewed_at && (
              <p className="text-[11px]">
                Last reviewed: {new Date(issue.moderation_reviewed_at).toLocaleString()}
                {issue.moderation_notes ? ` · Note: "${issue.moderation_notes}"` : ''}
              </p>
            )}
          </div>

          <div className="mt-3 space-y-2.5 border-t border-[#E5EBE7] pt-3">
            <input
              type="text"
              value={moderationNotes}
              onChange={(e) => setModerationNotes(e.target.value)}
              placeholder="Optional internal moderation note..."
              className="w-full rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-xs focus:border-[#176B4D] focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={moderationMutation.isPending}
                onClick={() => moderationMutation.mutate('mark_legitimate')}
                className="rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                Mark as Legitimate
              </button>
              <button
                type="button"
                disabled={moderationMutation.isPending}
                onClick={() => moderationMutation.mutate('dismiss_flag')}
                className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#E8F1EC] disabled:opacity-50"
              >
                Dismiss Flag
              </button>
              <button
                type="button"
                disabled={moderationMutation.isPending}
                onClick={() => moderationMutation.mutate('confirm_spam')}
                className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-[#D94B4B] hover:bg-[#D94B4B] hover:text-white disabled:opacity-50"
              >
                Confirm Spam
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Evidence Photos */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-semibold text-[#17231E]">
            Reporter Evidence ({beforePhotos.length})
          </h2>
          {beforePhotos.length === 0 ? (
            <p className="mt-3 text-xs text-[#68766F]">No initial photos uploaded.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {beforePhotos.map((img) => (
                <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                  <img
                    src={img.public_url}
                    alt="Reporter evidence"
                    className="h-32 w-full rounded-lg border border-[#E5EBE7] object-cover hover:opacity-90"
                  />
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-semibold text-[#17231E]">
            Worker Completion Evidence ({afterPhotos.length})
          </h2>
          {afterPhotos.length === 0 ? (
            <p className="mt-3 text-xs text-[#68766F]">No completion photos uploaded yet.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {afterPhotos.map((img) => (
                <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                  <img
                    src={img.public_url}
                    alt="Completion evidence"
                    className="h-32 w-full rounded-lg border border-[#E5EBE7] object-cover hover:opacity-90"
                  />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {(coordInfo?.ward_name || coordInfo?.primary_department_name || (coordInfo?.coordinations.length ?? 0) > 0) && (
        <div className="space-y-3 rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
              <GitMerge className="h-4 w-4 text-[#176B4D]" />
              <span>Department &amp; Coordination Overview</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {coordInfo?.ward_name && (
                <span className="rounded-full bg-[#E8F1EC] px-2.5 py-0.5 font-medium text-[#176B4D]">
                  Ward: {coordInfo.ward_name}
                </span>
              )}
              <Link to="/admin/coordination" className="font-medium text-[#176B4D] hover:underline">
                Manage Coordination
              </Link>
            </div>
          </div>
          {coordInfo?.primary_department_name && (
            <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs text-[#68766F]">
              <span className="font-semibold text-[#17231E]">Primary Department:</span>{' '}
              {coordInfo.primary_department_name}
              {coordInfo.primary_worker_name && ` · Worker: ${coordInfo.primary_worker_name}`}
            </div>
          )}
          {(coordInfo?.coordinations.length ?? 0) > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {coordInfo!.coordinations.map((c) => (
                <div key={c.id} className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#17231E]">
                      {c.department_name} ({c.role_type})
                    </span>
                    <span className="rounded-full border border-[#E5EBE7] bg-white px-2 py-0.5 text-[11px] font-medium capitalize text-[#176B4D]">
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-[#68766F]">{c.task_description}</p>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[#68766F]">
                    {c.assigned_worker_name && <span>Worker: {c.assigned_worker_name}</span>}
                    {c.deadline && <span>Due: {new Date(c.deadline).toLocaleDateString()}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Map & Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-[#17231E]">Location</h2>
          <MapPanel
            issues={[issue]}
            center={[issue.latitude, issue.longitude]}
            zoom={15}
            height="300px"
          />
        </div>
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Status Timeline</h2>
          <IssueTimeline history={issue.status_history ?? []} />
        </div>
      </div>

      {/* Department Rerouting & History */}
      {id && <AdminRoutingCard issueId={id} currentDeptId={issue.department_id ?? null} />}

      {/* Staff Notes */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#176B4D]" />
          <h2 className="text-sm font-semibold text-[#17231E]">Staff &amp; Citizen Notes</h2>
        </div>

        <div className="mt-4 space-y-3">
          {(issue.comments ?? []).length === 0 ? (
            <p className="text-xs text-[#68766F]">No notes recorded yet.</p>
          ) : (
            (issue.comments ?? []).map((c) => (
              <div key={c.id} className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3">
                <div className="flex items-center justify-between text-xs text-[#68766F]">
                  <span className="font-medium text-[#17231E]">
                    {c.author?.full_name ?? 'Staff'}
                    {c.is_internal && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-[#D99A27]">
                        Internal
                      </span>
                    )}
                  </span>
                  <span>{new Date(c.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-sm text-[#17231E]">{c.content}</p>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentText.trim()) return;
            commentMutation.mutate();
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add an administrative or dispatch note..."
            className="flex-1 rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-[#68766F]">
            <input
              type="checkbox"
              checked={isInternal}
              onChange={(e) => setIsInternal(e.target.checked)}
              className="rounded border-[#E5EBE7]"
            />
            Internal only
          </label>
          <button
            type="submit"
            disabled={!commentText.trim() || commentMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Post Note
          </button>
        </form>
      </div>
    </div>
  );
}

interface RoutingHistoryEntry {
  id: string;
  from_department_name: string | null;
  to_department_name: string | null;
  routing_mode: string;
  reason: string | null;
  created_at: string;
}

function AdminRoutingCard({
  issueId,
  currentDeptId,
}: {
  issueId: string;
  currentDeptId: string | null;
}) {
  const queryClient = useQueryClient();
  const [targetDeptId, setTargetDeptId] = useState(currentDeptId ?? '');
  const [supportingDeptId, setSupportingDeptId] = useState('');
  const [rerouteReason, setRerouteReason] = useState('');

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<{ id: string; name: string; is_active: boolean }[]>('/departments')).data,
  });

  const { data: history = [] } = useQuery({
    queryKey: ['issue-routing-history', issueId],
    queryFn: async () =>
      (await api.get<RoutingHistoryEntry[]>(`/issues/${issueId}/routing-history`)).data,
  });

  const rerouteMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/issues/${issueId}/reroute`, {
          department_id: targetDeptId,
          reason: rerouteReason.trim(),
          supporting_department_ids: supportingDeptId ? [supportingDeptId] : [],
        })
      ).data,
    onSuccess: () => {
      toast.success('Department routing updated.');
      setRerouteReason('');
      setSupportingDeptId('');
      void queryClient.invalidateQueries({ queryKey: ['admin-issue', issueId] });
      void queryClient.invalidateQueries({ queryKey: ['issue-routing-history', issueId] });
      void queryClient.invalidateQueries({ queryKey: ['issue-coordinations', issueId] });
    },
    onError: () => toast.error('Unable to reroute department.'),
  });

  return (
    <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-4">
      <div className="flex items-center gap-2">
        <GitBranch className="h-4 w-4 text-[#176B4D]" />
        <h2 className="text-sm font-semibold text-[#17231E]">Department Routing &amp; Reassignment</h2>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!targetDeptId || rerouteReason.trim().length < 3) {
            toast.info('Select a target department and provide a brief reason.');
            return;
          }
          rerouteMutation.mutate();
        }}
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-4"
      >
        <select
          aria-label="Target department"
          value={targetDeptId}
          onChange={(e) => setTargetDeptId(e.target.value)}
          className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs text-[#17231E]"
        >
          <option value="">Select department...</option>
          {departments
            .filter((d) => d.is_active)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Request supporting department"
          value={supportingDeptId}
          onChange={(e) => setSupportingDeptId(e.target.value)}
          className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs text-[#17231E]"
        >
          <option value="">Optional supporting dept...</option>
          {departments
            .filter((d) => d.is_active && d.id !== targetDeptId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                + {d.name}
              </option>
            ))}
        </select>
        <input
          type="text"
          value={rerouteReason}
          onChange={(e) => setRerouteReason(e.target.value)}
          placeholder="Reason for reassignment..."
          className="rounded-lg border border-[#E5EBE7] px-3 py-2 text-xs focus:border-[#176B4D] focus:outline-none"
        />
        <button
          type="submit"
          disabled={rerouteMutation.isPending}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
        >
          <Building2 className="h-3.5 w-3.5" />
          Reroute Issue
        </button>
      </form>

      {history.length > 0 && (
        <div className="space-y-2 border-t border-[#E5EBE7] pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
            Routing History
          </p>
          {history.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs"
            >
              <div>
                <span className="font-medium text-[#17231E]">
                  {entry.from_department_name ? `${entry.from_department_name} → ` : ''}
                  {entry.to_department_name ?? 'Unassigned'}
                </span>
                <span className="ml-2 rounded bg-[#E8F1EC] px-1.5 py-0.5 text-[10px] font-medium text-[#176B4D]">
                  {entry.routing_mode}
                </span>
                {entry.reason && <p className="mt-0.5 text-[#68766F]">{entry.reason}</p>}
              </div>
              <span className="text-[11px] text-[#68766F]">
                {new Date(entry.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
