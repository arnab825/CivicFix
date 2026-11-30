import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Play, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import type { Assignment } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export function WorkerDashboardPage() {
  const queryClient = useQueryClient();

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) =>
      api.patch(`/assignments/${id}`, { status, notes: `Marked ${status} by field worker` }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['worker-assignments'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Field Worker Assignments
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Review assigned tasks, update work progress, and submit completion reports.
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No active assignments"
          description="You currently have no assigned field work. New assignments will appear here."
        />
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => (
            <div
              key={a.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#68766F]">
                    {a.issue?.report_code ?? a.issue_id}
                  </span>
                  {a.issue && <StatusBadge status={a.issue.status} />}
                </div>
                <h3 className="text-base font-semibold text-[#17231E]">
                  {a.issue?.title ?? 'Assigned Issue'}
                </h3>
                {a.notes && <p className="text-sm text-[#68766F]">{a.notes}</p>}
              </div>

              <div className="flex items-center gap-2">
                {a.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => updateMutation.mutate({ id: a.id, status: 'accepted' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Accept &amp; Start
                  </button>
                )}
                {a.status === 'accepted' && (
                  <button
                    type="button"
                    onClick={() => updateMutation.mutate({ id: a.id, status: 'completed' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Resolved
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
