import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, History } from 'lucide-react';
import { api } from '@/lib/api';
import type { Assignment } from '@/types';
import type { WorkerCoordination } from './WorkerDashboardPage';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export function WorkerHistoryPage() {
  const { data: assignments = [], isLoading: loadingAssignments } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const { data: coordinations = [], isLoading: loadingCoords } = useQuery({
    queryKey: ['worker-coordinations'],
    queryFn: async () => (await api.get<WorkerCoordination[]>('/government/my-coordinations')).data,
  });

  if (loadingAssignments || loadingCoords) return <LoadingSkeleton rows={4} />;

  const completed = [
    ...assignments
      .filter((a) => a.status === 'completed')
      .map((a) => ({
        key: `primary:${a.id}`,
        issueId: a.issue_id,
        code: a.issue?.report_code ?? a.issue_id,
        title: a.issue?.title ?? 'Completed Issue',
        address: a.issue?.address ?? '—',
        severity: a.issue?.severity,
        typeLabel: 'Primary Assignment',
        note: a.notes ?? '—',
        resolvedAt: a.updated_at,
      })),
    ...coordinations
      .filter((c) => c.status === 'completed')
      .map((c) => ({
        key: `supporting:${c.id}`,
        issueId: c.issue_id,
        code: c.report_code || c.issue_id,
        title: c.issue_title || 'Completed Coordination Task',
        address: c.issue_address ?? '—',
        severity: c.issue_severity,
        typeLabel: `Supporting (${c.department_name})`,
        note: c.task_description || '—',
        resolvedAt: c.updated_at ?? c.created_at,
      })),
  ].sort((a, b) => new Date(b.resolvedAt).getTime() - new Date(a.resolvedAt).getTime());

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
          Completed Work History
        </h1>
        <p className="text-xs text-[#68766F]">
          Archive of all resolved primary assignments and completed supporting department tasks.
        </p>
      </div>

      {completed.length === 0 ? (
        <EmptyState
          icon={History}
          title="No completed tasks yet"
          description="Tasks you mark as resolved will appear in your completed work log."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
              <tr>
                <th className="px-3.5 py-2.5">Code</th>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">Issue</th>
                <th className="px-3.5 py-2.5">Priority</th>
                <th className="px-3.5 py-2.5">Completion Note</th>
                <th className="px-3.5 py-2.5">Resolved</th>
                <th className="px-3.5 py-2.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {completed.map((item) => (
                <tr key={item.key} className="hover:bg-[#F8FAF9]">
                  <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-[#176B4D]">
                    {item.code}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    <span className="rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10px] font-medium text-[#176B4D]">
                      {item.typeLabel}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="font-semibold text-[#17231E]">{item.title}</div>
                    <div className="text-[11px] text-[#68766F]">{item.address}</div>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5">
                    {item.severity && <PriorityBadge severity={item.severity} />}
                  </td>
                  <td className="max-w-xs truncate px-3.5 py-2.5 text-[#68766F]">{item.note}</td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-[#176B4D]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {new Date(item.resolvedAt).toLocaleDateString()}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                    <Link
                      to={`/worker/tasks/${item.issueId}`}
                      className="rounded-md border border-[#E5EBE7] px-2.5 py-1 text-[11px] font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
