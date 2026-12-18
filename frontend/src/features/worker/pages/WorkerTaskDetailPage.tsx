import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  GitMerge,
  MapPin,
  MessageSquare,
  Play,
  Send,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Assignment, Issue, IssueComment, IssueStatusHistory } from '@/types';
import type { WorkerCoordination } from './WorkerDashboardPage';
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
  const [uploadingType, setUploadingType] = useState<'before' | 'after' | null>(null);

  const { data: issue, isLoading, isError } = useQuery({
    queryKey: ['worker-task-detail', id],
    queryFn: async () => (await api.get<IssueDetail>(`/issues/${id}`)).data,
    enabled: Boolean(id),
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const { data: myCoordinations = [] } = useQuery({
    queryKey: ['worker-coordinations'],
    queryFn: async () => (await api.get<WorkerCoordination[]>('/government/my-coordinations')).data,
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
            assigned_worker_id?: string | null;
            assigned_worker_name?: string | null;
            deadline?: string | null;
          }[];
        }>(`/issues/${id}/coordinations`)
      ).data,
    enabled: Boolean(id),
  });

  const activeAssignment = assignments.find((a) => a.issue_id === id && a.status !== 'rejected');
  const activeCoord = myCoordinations.find((c) => c.issue_id === id);

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['worker-task-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['worker-assignments'] });
    queryClient.invalidateQueries({ queryKey: ['worker-coordinations'] });
    queryClient.invalidateQueries({ queryKey: ['issue-coordinations', id] });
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

  const coordMutation = useMutation({
    mutationFn: async ({ coordId, status }: { coordId: string; status: 'in_progress' | 'completed' }) =>
      api.patch(`/government/my-coordinations/${coordId}`, { status }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.status === 'completed' ? 'Supporting task completed!' : 'Supporting task started.',
      );
      refreshAll();
    },
    onError: () => toast.error('Failed to update supporting task.'),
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

  const handleUploadPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>,
    imageType: 'before' | 'after',
  ) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploadingType(imageType);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.post(`/issues/${id}/upload`, formData, {
        params: { image_type: imageType },
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(
        imageType === 'after' ? 'Completion photo uploaded!' : 'Site photo uploaded!',
      );
      refreshAll();
    } catch {
      toast.error('Failed to upload photo.');
    } finally {
      setUploadingType(null);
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
          Back to My Work
        </Link>
      </div>
    );
  }

  const beforePhotos = (issue.images ?? []).filter((img) => img.image_type !== 'after');
  const afterPhotos = (issue.images ?? []).filter((img) => img.image_type === 'after');

  const deadline = activeCoord?.deadline ?? issue.resolution_deadline ?? null;
  const workInstructions =
    activeCoord?.task_description ||
    activeAssignment?.notes ||
    'Inspect site conditions, resolve the reported issue, and upload after-repair photo evidence.';

  return (
    <div className="space-y-4">
      {/* Top Bar + Worker Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/worker"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#68766F] hover:text-[#176B4D]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Work
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {activeAssignment && activeAssignment.status === 'pending' && (
            <button
              type="button"
              disabled={updateMutation.isPending}
              onClick={() => updateMutation.mutate('accepted')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {updateMutation.isPending ? 'Accepting...' : 'Accept & Start Primary'}
            </button>
          )}
          {activeAssignment && activeAssignment.status === 'accepted' && (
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {updateMutation.isPending ? 'Resolving...' : 'Mark Resolved'}
              </button>
            </div>
          )}
          {activeCoord && activeCoord.status === 'pending' && (
            <button
              type="button"
              disabled={coordMutation.isPending}
              onClick={() => coordMutation.mutate({ coordId: activeCoord.id, status: 'in_progress' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {coordMutation.isPending ? 'Starting...' : 'Start Supporting Task'}
            </button>
          )}
          {activeCoord && activeCoord.status === 'in_progress' && (
            <button
              type="button"
              disabled={coordMutation.isPending}
              onClick={() => coordMutation.mutate({ coordId: activeCoord.id, status: 'completed' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {coordMutation.isPending ? 'Saving...' : 'Complete Supporting Task'}
            </button>
          )}
        </div>
      </div>

      {/* 1. Task Information, 2. Issue Description, 4. Priority & Deadline */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#176B4D]">{issue.report_code}</span>
            {activeAssignment && (
              <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10px] font-semibold text-[#176B4D]">
                Primary Assignment ({activeAssignment.status})
              </span>
            )}
            {activeCoord && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-[#17231E]">
                Supporting Task ({activeCoord.status.replace('_', ' ')})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <PriorityBadge severity={issue.severity} />
            <StatusBadge status={issue.status} />
          </div>
        </div>

        <h1 className="text-lg font-bold text-[#17231E] sm:text-xl">{issue.title}</h1>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#68766F]">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            Reported {new Date(issue.created_at).toLocaleDateString()}
          </span>
          {deadline && (
            <span className="inline-flex items-center gap-1 font-medium text-[#D99A27]">
              <CalendarClock className="h-3.5 w-3.5" />
              Deadline {new Date(deadline).toLocaleString()}
            </span>
          )}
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

        <p className="text-sm leading-relaxed text-[#17231E]">{issue.description}</p>

        {/* 5. Department Info, 6. Assignment Info, 7. Work Instructions */}
        <div className="grid grid-cols-1 gap-3 border-t border-[#E5EBE7] pt-3 md:grid-cols-3">
          <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#17231E]">
              <Building2 className="h-3.5 w-3.5 text-[#176B4D]" />
              Department Information
            </div>
            <p className="mt-1 text-[#68766F]">
              Primary: {coordInfo?.primary_department_name ?? issue.department?.name ?? 'Unassigned'}
            </p>
            {coordInfo?.ward_name && (
              <p className="mt-0.5 text-[#176B4D]">Ward: {coordInfo.ward_name}</p>
            )}
          </div>

          <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#17231E]">
              <User className="h-3.5 w-3.5 text-[#176B4D]" />
              Assignment Information
            </div>
            <p className="mt-1 text-[#68766F]">
              Lead Worker: {coordInfo?.primary_worker_name ?? 'Assigned Crew'}
            </p>
            <p className="mt-0.5 capitalize text-[#68766F]">
              Task State:{' '}
              {(activeAssignment?.status ?? activeCoord?.status ?? issue.status).replace('_', ' ')}
            </p>
          </div>

          <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#17231E]">
              <ClipboardList className="h-3.5 w-3.5 text-[#176B4D]" />
              Work Instructions
            </div>
            <p className="mt-1 text-[#68766F]">{workInstructions}</p>
          </div>
        </div>
      </div>

      {/* 8. Before & After Evidence */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#17231E]">
              Before — Site Evidence ({beforePhotos.length})
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#E8F1EC]">
              <Camera className="h-3 w-3" />
              {uploadingType === 'before' ? 'Uploading...' : 'Add Before Photo'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingType !== null}
                onChange={(e) => handleUploadPhoto(e, 'before')}
              />
            </label>
          </div>
          {beforePhotos.length === 0 ? (
            <p className="mt-2.5 text-xs text-[#68766F]">No initial photos uploaded.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
                    className="h-28 w-full object-cover hover:opacity-90"
                  />
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#17231E]">
              After — Completion Evidence ({afterPhotos.length})
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#E8F1EC] px-2.5 py-1 text-[11px] font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white">
              <Camera className="h-3 w-3" />
              {uploadingType === 'after' ? 'Uploading...' : 'Upload After Photo'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingType !== null}
                onChange={(e) => handleUploadPhoto(e, 'after')}
              />
            </label>
          </div>
          {afterPhotos.length === 0 ? (
            <p className="mt-2.5 text-xs text-[#68766F]">
              Upload after-repair photo evidence once work is completed on-site.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
                    className="h-28 w-full object-cover hover:opacity-90"
                  />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Department Coordination Breakdown */}
      {(coordInfo?.coordinations.length ?? 0) > 0 && (
        <div className="space-y-2.5 rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#17231E]">
            <GitMerge className="h-3.5 w-3.5 text-[#176B4D]" />
            <span>Interdepartmental Coordination ({coordInfo!.coordinations.length})</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {coordInfo!.coordinations.map((c) => (
              <div key={c.id} className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#17231E]">
                    {c.department_name} ({c.role_type})
                  </span>
                  <span className="rounded-full border border-[#E5EBE7] bg-white px-2 py-0.5 text-[10px] font-medium capitalize text-[#176B4D]">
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
        </div>
      )}

      {/* 3. Location & Map + 9. Progress Timeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs space-y-2.5">
          <h2 className="text-xs font-semibold text-[#17231E]">Site Location &amp; Map</h2>
          <MapPanel
            issues={[issue]}
            center={[issue.latitude, issue.longitude]}
            zoom={15}
            height="280px"
          />
        </div>
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
          <h2 className="mb-3 text-xs font-semibold text-[#17231E]">Progress Timeline</h2>
          <IssueTimeline history={issue.status_history ?? []} />
        </div>
      </div>

      {/* 10. Field Notes & Communication */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#176B4D]" />
          <h2 className="text-xs font-semibold text-[#17231E]">Field Notes &amp; Communication</h2>
        </div>

        <div className="mt-3 space-y-2">
          {(issue.comments ?? []).length === 0 ? (
            <p className="text-xs text-[#68766F]">No field notes added yet.</p>
          ) : (
            (issue.comments ?? []).map((c) => (
              <div key={c.id} className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#68766F]">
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
                <p className="mt-1 text-xs text-[#17231E]">{c.content}</p>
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
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add an on-site inspection or progress note..."
            className="flex-1 rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-xs focus:border-[#176B4D] focus:outline-none"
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
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {commentMutation.isPending ? 'Posting...' : 'Post Note'}
          </button>
        </form>
      </div>
    </div>
  );
}
