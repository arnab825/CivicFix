import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, MapPin, Search, SearchCheck } from 'lucide-react';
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
  const [codeQuery, setCodeQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');

  const { data: myIssues = [], isLoading } = useQuery({
    queryKey: ['my-issues', profile?.id],
    queryFn: async () => (await api.get<Issue[]>('/issues', { params: { mine: true } })).data,
  });

  const matchingByCode = codeQuery.trim()
    ? myIssues.find((i) =>
        i.report_code.toLowerCase().includes(codeQuery.trim().toLowerCase()),
      )
    : undefined;

  const activeIssue =
    matchingByCode ??
    myIssues.find((i) => i.id === selectedId) ??
    myIssues[0];

  const { data: detail } = useQuery({
    queryKey: ['issue-detail', activeIssue?.id],
    queryFn: async () => (await api.get<IssueDetail>(`/issues/${activeIssue!.id}`)).data,
    enabled: Boolean(activeIssue?.id),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  const currentStageIdx = activeIssue ? getStageIndex(activeIssue.status) : 0;
  const beforePhotos = (detail?.images ?? []).filter((img) => img.image_type !== 'after');
  const afterPhotos = (detail?.images ?? []).filter((img) => img.image_type === 'after');

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Track Report Status
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Follow live resolution stages, assigned department, and before-and-after repair evidence.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
          <input
            type="text"
            value={codeQuery}
            onChange={(e) => setCodeQuery(e.target.value)}
            placeholder="Search by code (e.g. CF-2026-...)"
            className="w-full rounded-lg border border-[#E5EBE7] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#176B4D] focus:outline-none"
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
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
            >
              Report an Issue
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: My Reports Selector */}
          <div className="space-y-3 lg:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#68766F]">
              Your Reports ({myIssues.length})
            </h2>
            {myIssues.map((issue) => {
              const isSelected = activeIssue?.id === issue.id;
              return (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => {
                    setCodeQuery('');
                    setSelectedId(issue.id);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#176B4D] bg-[#E8F1EC]/50'
                      : 'border-[#E5EBE7] bg-white hover:border-[#176B4D]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#176B4D]">{issue.report_code}</span>
                    <StatusBadge status={issue.status} />
                  </div>
                  <div className="mt-1.5 line-clamp-1 text-sm font-semibold text-[#17231E]">
                    {issue.title}
                  </div>
                  <div className="mt-1 text-xs text-[#68766F]">
                    {new Date(issue.created_at).toLocaleDateString()}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Live Progress & Evidence */}
          {activeIssue && (
            <div className="space-y-6 lg:col-span-8">
              <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#176B4D]">
                        {activeIssue.report_code}
                      </span>
                      <PriorityBadge severity={activeIssue.severity} />
                      <StatusBadge status={activeIssue.status} />
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#17231E]">{activeIssue.title}</h2>
                    {activeIssue.address && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-[#68766F]">
                        <MapPin className="h-3.5 w-3.5 text-[#176B4D]" />
                        {activeIssue.address}
                      </p>
                    )}
                  </div>
                  <Link
                    to={`/issues/${activeIssue.id}`}
                    className="rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                  >
                    Full Page
                  </Link>
                </div>

                {/* 6-Stage Progress Stepper */}
                <div className="grid grid-cols-3 gap-2 pt-2 sm:grid-cols-6">
                  {PROGRESS_STAGES.map((stage, idx) => {
                    const done = idx <= currentStageIdx;
                    return (
                      <div key={stage.key} className="space-y-1.5 text-center">
                        <div
                          className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                            done
                              ? 'bg-[#176B4D] text-white'
                              : 'border border-[#E5EBE7] bg-[#F8FAF9] text-[#68766F]'
                          }`}
                        >
                          {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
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

                {activeIssue.department && (
                  <div className="rounded-lg bg-[#F8FAF9] px-3.5 py-2.5 text-xs text-[#68766F]">
                    Assigned Department:{' '}
                    <span className="font-semibold text-[#17231E]">
                      {activeIssue.department.name}
                    </span>
                  </div>
                )}
              </div>

              {/* Before / After Photos */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                  <h3 className="text-sm font-semibold text-[#17231E]">
                    Your Submitted Photos ({beforePhotos.length})
                  </h3>
                  {beforePhotos.length === 0 ? (
                    <p className="mt-2 text-xs text-[#68766F]">No photos attached.</p>
                  ) : (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {beforePhotos.map((img) => (
                        <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                          <img
                            src={img.public_url}
                            alt="Submitted evidence"
                            className="h-28 w-full rounded-lg border border-[#E5EBE7] object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                  <h3 className="text-sm font-semibold text-[#17231E]">
                    Completion Evidence ({afterPhotos.length})
                  </h3>
                  {afterPhotos.length === 0 ? (
                    <p className="mt-2 text-xs text-[#68766F]">
                      After-repair photos will appear here once the field worker completes the task.
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {afterPhotos.map((img) => (
                        <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                          <img
                            src={img.public_url}
                            alt="Completion evidence"
                            className="h-28 w-full rounded-lg border border-[#E5EBE7] object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Timeline */}
              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h3 className="mb-4 text-sm font-semibold text-[#17231E]">Resolution Timeline</h3>
                <IssueTimeline history={detail?.status_history ?? []} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
