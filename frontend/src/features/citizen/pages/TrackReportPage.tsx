import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, GitMerge, MapPin, Search, SearchCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { Issue, IssueStatusHistory } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { IssueTimeline } from '@/components/issues/IssueTimeline';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface IssueDetail extends Issue {
  status_history?: IssueStatusHistory[];
}

const PROGRESS_STAGES = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'verified', label: 'Verified' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'closed', label: 'Closed' },
] as const;

function getStageIndex(status: string): number {
  if (status === 'under_review') return 0;
  const idx = PROGRESS_STAGES.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export function TrackReportPage() {
  const { profile } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [codeQuery, setCodeQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => searchParams.get('id') ?? '');

  useEffect(() => {
    const paramId = searchParams.get('id');
    if (paramId) setSelectedId(paramId);
  }, [searchParams]);
  const [disputeReason, setDisputeReason] = useState('');
  const [showDispute, setShowDispute] = useState(false);

  const {
    data: myIssues = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['my-issues', profile?.id],
    queryFn: async () => (await api.get<Issue[]>('/issues', { params: { mine: true } })).data,
  });

  const q = codeQuery.trim().toLowerCase();
  const visibleIssues = q
    ? myIssues.filter(
        (i) =>
          i.report_code.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q),
      )
    : myIssues;

  const activeIssue =
    visibleIssues.find((i) => i.id === selectedId) ??
    visibleIssues[0] ??
    myIssues.find((i) => i.id === selectedId) ??
    myIssues[0];

  const verifyMutation = useMutation({
    mutationFn: async ({ action, reason }: { action: 'confirm' | 'dispute'; reason?: string }) =>
      api.post(`/issues/${activeIssue!.id}/citizen-verify`, { action, reason }),
    onSuccess: (_d, vars) => {
      toast.success(
        vars.action === 'confirm'
          ? 'Thank you! Issue marked confirmed and closed.'
          : 'Dispute submitted and escalated to an administrator.',
      );
      setShowDispute(false);
      setDisputeReason('');
      queryClient.invalidateQueries({ queryKey: ['my-issues', profile?.id] });
      queryClient.invalidateQueries({ queryKey: ['issue-detail', activeIssue?.id] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Unable to verify resolution.';
      toast.error(msg);
    },
  });

  const { data: detail, isFetching: detailLoading } = useQuery({
    queryKey: ['issue-detail', activeIssue?.id],
    queryFn: async () => (await api.get<IssueDetail>(`/issues/${activeIssue!.id}`)).data,
    enabled: Boolean(activeIssue?.id),
  });

  const { data: coordInfo } = useQuery({
    queryKey: ['issue-coordinations', activeIssue?.id],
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
        }>(`/issues/${activeIssue!.id}/coordinations`)
      ).data,
    enabled: Boolean(activeIssue?.id),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  if (isError) {
    return (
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
    );
  }

  const currentStageIdx = activeIssue ? getStageIndex(activeIssue.status) : 0;
  const beforePhotos = (detail?.images ?? []).filter((img) => img.image_type !== 'after');
  const afterPhotos = (detail?.images ?? []).filter((img) => img.image_type === 'after');

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Track Report Status
          </h1>
          <p className="text-xs text-[#68766F]">
            Follow live resolution stages, assigned department, and before-and-after repair evidence.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#68766F]" />
          <input
            type="text"
            value={codeQuery}
            onChange={(e) => setCodeQuery(e.target.value)}
            placeholder="Search by code or title..."
            className="w-full rounded-lg border border-[#E5EBE7] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#176B4D] focus:outline-none"
          />
        </div>
      </div>

      {myIssues.length === 0 ? (
        <EmptyState
          icon={SearchCheck}
          title="No reports to track yet"
          description="Once you submit a civic issue, you can follow every stage of its resolution here."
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
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Reports Queue + Resolution Timeline */}
          <div className="min-w-0 space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-[#E5EBE7] bg-white p-3 shadow-2xs">
              <div className="mb-2 flex items-center justify-between px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
                  Your Reports ({visibleIssues.length})
                </h2>
              </div>
              {visibleIssues.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-[#68766F]">
                  No reports match &ldquo;{codeQuery}&rdquo;.
                </p>
              ) : (
                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
                  {visibleIssues.map((issue) => {
                    const isSelected = activeIssue?.id === issue.id;
                    return (
                      <button
                        key={issue.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(issue.id);
                          setSearchParams({ id: issue.id }, { replace: true });
                        }}
                        className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[#176B4D] bg-[#E8F1EC]/60'
                            : 'border-[#E5EBE7] bg-[#F8FAF9]/60 hover:border-[#176B4D]/40 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-medium text-[#176B4D]">
                            {issue.report_code}
                          </span>
                          <StatusBadge status={issue.status} />
                        </div>
                        <div className="mt-1 line-clamp-1 text-xs font-semibold text-[#17231E]">
                          {issue.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#68766F]">
                          {new Date(issue.created_at).toLocaleDateString()}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {activeIssue && (
              <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
                <h3 className="mb-3 text-xs font-semibold text-[#17231E]">Resolution Timeline</h3>
                <IssueTimeline history={detail?.status_history ?? []} />
              </div>
            )}
          </div>

          {/* Right: Live Progress & Evidence */}
          {activeIssue && (
            <div className="min-w-0 space-y-4 lg:col-span-8">
              <div className="space-y-4 rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-[#176B4D]">
                        {activeIssue.report_code}
                      </span>
                      <PriorityBadge severity={activeIssue.severity} />
                      <StatusBadge status={activeIssue.status} />
                      {activeIssue.category && (
                        <span className="rounded-md border border-[#E5EBE7] bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#68766F]">
                          {activeIssue.category.name}
                        </span>
                      )}
                      {detailLoading && (
                        <span className="text-[11px] text-[#68766F]">Syncing...</span>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-base font-bold text-[#17231E]">
                      {activeIssue.title}
                    </h2>
                    {activeIssue.address && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#68766F]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
                        <span className="truncate">{activeIssue.address}</span>
                      </p>
                    )}
                  </div>
                  <Link
                    to={`/issues/${activeIssue.id}`}
                    className="shrink-0 rounded-lg border border-[#E5EBE7] px-2.5 py-1 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                  >
                    Full Page
                  </Link>
                </div>

                {/* 6-Stage Progress Stepper */}
                <div className="relative">
                  <div className="absolute left-[8%] right-[8%] top-3 hidden h-0.5 bg-[#E5EBE7] sm:block">
                    <div
                      className="h-full bg-[#176B4D] transition-all duration-300"
                      style={{
                        width: `${(currentStageIdx / (PROGRESS_STAGES.length - 1)) * 100}%`,
                      }}
                    />
                  </div>
                  <div className="relative grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {PROGRESS_STAGES.map((stage, idx) => {
                      const done = idx <= currentStageIdx;
                      const isCurrent = idx === currentStageIdx;
                      return (
                        <div key={stage.key} className="space-y-1 text-center">
                          <div
                            className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold transition-all ${
                              done
                                ? 'bg-[#176B4D] text-white'
                                : 'border border-[#E5EBE7] bg-white text-[#68766F]'
                            } ${isCurrent ? 'ring-4 ring-[#176B4D]/15' : ''}`}
                          >
                            {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              done ? 'text-[#17231E]' : 'text-[#68766F]'
                            }`}
                          >
                            {stage.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {(activeIssue.department || coordInfo?.ward_name) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8FAF9] px-3 py-2 text-xs text-[#68766F]">
                    {activeIssue.department && (
                      <span>
                        Assigned Department:{' '}
                        <span className="font-semibold text-[#17231E]">
                          {activeIssue.department.name}
                        </span>
                      </span>
                    )}
                    {coordInfo?.ward_name && (
                      <span>
                        Ward:{' '}
                        <span className="font-semibold text-[#176B4D]">
                          {coordInfo.ward_name}
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {(coordInfo?.coordinations.length ?? 0) > 0 && (
                  <div className="space-y-2 rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17231E]">
                      <GitMerge className="h-3.5 w-3.5 text-[#176B4D]" />
                      <span>Coordinated Department Work</span>
                    </div>
                    <div
                      className={`grid grid-cols-1 gap-2 ${
                        coordInfo!.coordinations.length > 1 ? 'sm:grid-cols-2' : ''
                      }`}
                    >
                      {coordInfo!.coordinations.map((c) => (
                        <div key={c.id} className="rounded-lg border border-[#E5EBE7] bg-white p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#17231E]">
                              {c.department_name} ({c.role_type})
                            </span>
                            <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10px] font-medium capitalize text-[#176B4D]">
                              {c.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-[#68766F]">{c.task_description}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeIssue.status === 'resolved' && (
                  <div className="space-y-2.5 rounded-xl border border-[#176B4D]/25 bg-[#E8F1EC]/50 p-3.5">
                    <div className="text-xs font-semibold text-[#17231E]">
                      Please verify the completed work
                    </div>
                    <p className="text-xs text-[#68766F]">
                      Review the completion evidence below. Confirm if fixed, or dispute to escalate to an admin.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={verifyMutation.isPending}
                        onClick={() => verifyMutation.mutate({ action: 'confirm' })}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {verifyMutation.isPending ? 'Confirming...' : 'Confirm Resolution'}
                      </button>
                      <button
                        type="button"
                        disabled={verifyMutation.isPending}
                        onClick={() => setShowDispute((p) => !p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-[#D94B4B] hover:bg-red-50 disabled:opacity-50"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Dispute Result
                      </button>
                    </div>
                    {showDispute && (
                      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                        <input
                          type="text"
                          value={disputeReason}
                          onChange={(e) => setDisputeReason(e.target.value)}
                          placeholder="Describe why the resolution is incomplete..."
                          className="flex-1 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs focus:border-[#176B4D] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={verifyMutation.isPending || !disputeReason.trim()}
                          onClick={() =>
                            verifyMutation.mutate({ action: 'dispute', reason: disputeReason.trim() })
                          }
                          className="rounded-lg bg-[#D94B4B] px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {verifyMutation.isPending ? 'Submitting...' : 'Submit Dispute'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Before / After Photos */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
                  <h3 className="text-xs font-semibold text-[#17231E]">
                    Your Submitted Photos ({beforePhotos.length})
                  </h3>
                  {beforePhotos.length === 0 ? (
                    <p className="mt-2 text-xs text-[#68766F]">No photos attached.</p>
                  ) : (
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      {beforePhotos.map((img) => (
                        <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                          <img
                            src={img.public_url}
                            alt="Submitted evidence"
                            className="h-24 w-full rounded-lg border border-[#E5EBE7] object-cover hover:opacity-90"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
                  <h3 className="text-xs font-semibold text-[#17231E]">
                    Completion Evidence ({afterPhotos.length})
                  </h3>
                  {afterPhotos.length === 0 ? (
                    <p className="mt-2 text-xs text-[#68766F]">
                      After-repair photos will appear here once the field worker completes the task.
                    </p>
                  ) : (
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      {afterPhotos.map((img) => (
                        <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                          <img
                            src={img.public_url}
                            alt="Completion evidence"
                            className="h-24 w-full rounded-lg border border-[#E5EBE7] object-cover hover:opacity-90"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
