import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';
import type { Issue } from '@/types';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

const SLA_TARGET_HOURS: Record<string, number> = {
  critical: 12,
  high: 24,
  medium: 72,
  low: 168,
};

export function AdminSlaPage() {
  const {
    data: issues = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-issues'],
    queryFn: async () => (await api.get<Issue[]>('/issues')).data,
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (isError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-center">
        <p className="text-sm font-medium text-[#D94B4B]">Unable to load SLA watchlist.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-3 rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
        >
          Retry
        </button>
      </div>
    );
  }

  const now = Date.now();
  const openIssues = issues.filter(
    (i) => i.status !== 'resolved' && i.status !== 'closed' && i.status !== 'rejected',
  );

  const enriched = openIssues.map((i) => {
    const ageHours = Math.round((now - new Date(i.created_at).getTime()) / 3_600_000);
    const targetHours = SLA_TARGET_HOURS[i.severity] ?? 72;
    const isOverdue =
      (i.resolution_deadline && new Date(i.resolution_deadline).getTime() < now) ||
      ageHours > targetHours;
    return { issue: i, ageHours, targetHours, isOverdue };
  });

  const overdueList = enriched.filter((e) => e.isOverdue);
  const unassignedUrgent = enriched.filter(
    (e) =>
      !e.issue.assigned_worker_id &&
      (e.issue.severity === 'critical' || e.issue.severity === 'high'),
  );
  const onTrackCount = enriched.length - overdueList.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          SLA &amp; Escalations
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Monitor response-time targets by severity (Critical 12h · High 24h · Medium 72h · Low 7d).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Open Issues" value={openIssues.length} icon={Clock} accent="blue" />
        <StatCard title="SLA Overdue" value={overdueList.length} icon={AlertTriangle} accent="red" />
        <StatCard
          title="Unassigned High/Critical"
          value={unassignedUrgent.length}
          icon={ShieldAlert}
          accent="amber"
        />
        <StatCard title="Within SLA" value={onTrackCount} icon={CheckCircle2} accent="green" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <div className="border-b border-[#E5EBE7] px-5 py-4">
          <h2 className="text-sm font-semibold text-[#17231E]">Active SLA Watchlist</h2>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Issue</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Age / Target</th>
              <th className="px-4 py-3">SLA Health</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EBE7]">
            {enriched.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#68766F]">
                  No open issues requiring SLA monitoring.
                </td>
              </tr>
            ) : (
              enriched.map(({ issue, ageHours, targetHours, isOverdue }) => (
                <tr key={issue.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3 font-mono text-xs text-[#176B4D]">
                    <Link to={`/admin/issues/${issue.id}`} className="hover:underline">
                      {issue.report_code}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium text-[#17231E]">{issue.title}</td>
                  <td className="px-4 py-3">
                    <PriorityBadge severity={issue.severity} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={issue.status} />
                  </td>
                  <td className="px-4 py-3 text-xs text-[#68766F]">
                    {ageHours}h / {targetHours}h
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        isOverdue
                          ? 'bg-red-50 text-[#D94B4B]'
                          : 'bg-[#E8F1EC] text-[#176B4D]'
                      }`}
                    >
                      {isOverdue ? 'Breached' : 'On Track'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
