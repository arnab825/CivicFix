import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  GitMerge,
  MapPin,
  MessageSquare,
  Play,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Assignment, Issue, IssueComment, IssueStatusHistory } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { MapPanel } from '@/components/map/MapPanel';
import { IssueTimeline } from '@/components/issues/IssueTimeline';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface IssueDetail extends Issue {
  status_history?: IssueStatusHistory[];
  comments?: IssueComment[];
}

export function WorkerTaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [completionNote, setCompletionNote] = useState('');
  const [commentText, setCommentText] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [uploading, setUploading] = useState(false);

  const { data: issue, isLoading, isError } = useQuery({
    queryKey: ['worker-task-detail', id],
    queryFn: async () => (await api.get<IssueDetail>(`/issues/${id}`)).data,
    enabled: Boolean(id),
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const { data: coordInfo } = useQuery({
    queryKey: ['issue-coordinations', id],
    queryFn: async () =>
      (
        await api.get<{
          ward_name: string | null;
          coordinations: {
            id: string;
            department_name: string;
            role_type: string;
            task_description: string;
            status: string;
            deadline?: string | null;
          }[];
        }>(`/issues/${id}/coordinations`)
      ).data,
    enabled: Boolean(id),
  });

  const activeAssignment = assignments.find((a) => a.issue_id === id);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['worker-task-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['worker-assignments'] });
  };

  const updateMutation = useMutation({
    mutationFn: async (status: 'accepted' | 'completed') => {
      if (!activeAssignment) return;
      return api.patch(`/assignments/${activeAssignment.id}`, {
        status,
        notes:
          status === 'completed'
            ? completionNote.trim() || 'Completed and resolved by field worker'
            : 'Marked accepted by field worker',
      });
    },
    onSuccess: (_data, status) => {
      toast.success(status === 'completed' ? 'Task marked resolved!' : 'Task accepted & started.');
      setCompletionNote('');
      refreshAll();
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(detail ?? 'Failed to update task status.');
    },
  });

  const commentMutation = useMutation({
    mutationFn: async () =>
      api.post(`/issues/${id}/comments`, {
        content: commentText.trim(),
        is_internal: isInternal,
      }),
    onSuccess: () => {
      toast.success('Field note added.');
      setCommentText('');
      refreshAll();
    },
    onError: () => toast.error('Failed to post note.'),
  });

  const handleUploadAfterPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.post(`/issues/${id}/upload`, formData, {
        params: { image_type: 'after' },
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Completion photo uploaded!');
      refreshAll();
    } catch {
      toast.error('Failed to upload completion photo.');
    } finally {
      setUploading(false);
    }
  };

  if (isLoading) return <LoadingSkeleton rows={6} />;

  if (isError || !issue) {
    return (
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-[#17231E]">Task not found</h1>
        <Link
          to="/worker"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Assignments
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
          to="/worker"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#68766F] hover:text-[#176B4D]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Assignments
        </Link>

        {activeAssignment && (
          <div className="flex flex-wrap items-center gap-2">
            {activeAssignment.status === 'pending' && (
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate('accepted')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Accept &amp; Start
              </button>
            )}
            {activeAssignment.status === 'accepted' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={completionNote}
                  onChange={(e) => setCompletionNote(e.target.value)}
                  placeholder="Optional completion note..."
                  className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs focus:border-[#176B4D] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() => updateMutation.mutate('completed')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Resolved
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Issue Details Card */}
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
      </div>

      {/* Before & After Photo Evidence */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-semibold text-[#17231E]">
            Before — Reporter Evidence ({beforePhotos.length})
          </h2>
          {beforePhotos.length === 0 ? (
            <p className="mt-3 text-xs text-[#68766F]">No initial photos uploaded by reporter.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {beforePhotos.map((img) => (
                <a
                  key={img.id}
                  href={img.public_url}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-[#E5EBE7]"
                >
                  <img
                    src={img.public_url}
                    alt="Before evidence"
                    className="h-32 w-full object-cover hover:opacity-90"
                  />
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#17231E]">
              After — Completion Evidence ({afterPhotos.length})
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#E8F1EC] px-3 py-1.5 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white">
              <Camera className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : 'Upload After Photo'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={handleUploadAfterPhoto}
              />
            </label>
          </div>
          {afterPhotos.length === 0 ? (
            <p className="mt-3 text-xs text-[#68766F]">
              Upload after-repair photo evidence once work is completed on-site.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {afterPhotos.map((img) => (
                <a
                  key={img.id}
                  href={img.public_url}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-[#E5EBE7]"
                >
                  <img
                    src={img.public_url}
                    alt="After completion evidence"
                    className="h-32 w-full object-cover hover:opacity-90"
                  />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ward & Multi-Department Coordination */}
      {(coordInfo?.ward_name || (coordInfo?.coordinations.length ?? 0) > 0) && (
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
              <GitMerge className="h-4 w-4 text-[#176B4D]" />
              <span>Ward &amp; Interdepartmental Coordination</span>
            </div>
            {coordInfo?.ward_name && (
              <span className="rounded-full bg-[#E8F1EC] px-2.5 py-0.5 text-xs font-medium text-[#176B4D]">
                Ward: {coordInfo.ward_name}
              </span>
            )}
          </div>
          {(coordInfo?.coordinations.length ?? 0) > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {coordInfo!.coordinations.map((c) => (
                <div key={c.id} className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#17231E]">
                      {c.department_name} ({c.role_type})
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#176B4D] capitalize border border-[#E5EBE7]">
                      {c.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-[#68766F]">{c.task_description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Site Map & Status Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-[#17231E]">Site Location</h2>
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

      {/* Field Notes & Comments */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#176B4D]" />
          <h2 className="text-sm font-semibold text-[#17231E]">Field Notes &amp; Updates</h2>
        </div>

        <div className="mt-4 space-y-3">
          {(issue.comments ?? []).length === 0 ? (
            <p className="text-xs text-[#68766F]">No field notes added yet.</p>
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
            placeholder="Add an on-site inspection or progress note..."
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
