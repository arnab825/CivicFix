import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, History } from 'lucide-react';
import { api } from '@/lib/api';
import type { Assignment } from '@/types';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export function WorkerHistoryPage() {
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  if (isLoading) return <LoadingSkeleton rows={4} />;

  const completed = assignments.filter((a) => a.status === 'completed');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Completed Work History
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Archive of all resolved field assignments and uploaded completion evidence.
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
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Completion Note</th>
                <th className="px-4 py-3">Resolved</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {completed.map((a) => (
                <tr key={a.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3 font-mono text-xs text-[#68766F]">
                    {a.issue?.report_code ?? a.issue_id}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#17231E]">
                      {a.issue?.title ?? 'Completed Issue'}
                    </div>
                    <div className="text-xs text-[#68766F]">{a.issue?.address ?? '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    {a.issue && <PriorityBadge severity={a.issue.severity} />}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#68766F]">{a.notes ?? '—'}</td>
                  <td className="px-4 py-3 text-xs text-[#176B4D]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {new Date(a.updated_at).toLocaleDateString()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/worker/tasks/${a.issue_id}`}
                      className="rounded-md border border-[#E5EBE7] px-2.5 py-1 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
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
