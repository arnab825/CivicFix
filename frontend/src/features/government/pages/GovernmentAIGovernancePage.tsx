import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, CheckCircle2, Play, RefreshCw, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface AIDecisionItem {
  id: string;
  report_code: string;
  issue_title: string;
  action_type: string;
  recommended_category?: string | null;
  recommended_priority?: string | null;
  confidence?: number | null;
  model_version: string;
  human_decision: string;
  created_at: string;
}

export function GovernmentAIGovernancePage() {
  const queryClient = useQueryClient();

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['government-ai-decisions'],
    queryFn: async () => (await api.get<AIDecisionItem[]>('/government/ai-decisions')).data,
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      api.patch(`/government/ai-decisions/${id}/review`, { human_decision: decision }),
    onSuccess: () => {
      toast.success('Human oversight decision recorded.');
      queryClient.invalidateQueries({ queryKey: ['government-ai-decisions'] });
    },
  });

  const autoTriageMutation = useMutation({
    mutationFn: async () =>
      (await api.post<{ processed: number; verified_and_assigned: number; flagged_rejected: number }>('/ml/auto-triage')).data,
    onSuccess: (res) => {
      toast.success(
        `AI Triage processed ${res.processed} reports (${res.verified_and_assigned} assigned, ${res.flagged_rejected} flagged).`,
      );
      queryClient.invalidateQueries({ queryKey: ['government-ai-decisions'] });
    },
    onError: () => toast.error('Failed to run AI auto-triage.'),
  });

  const retrainMutation = useMutation({
    mutationFn: async () => (await api.post<{ samples_used: number; status: string }>('/ml/retrain')).data,
    onSuccess: (res) => {
      toast.success(`AI classifier retrained (${res.samples_used} samples).`);
    },
    onError: () => toast.error('Not enough labeled samples to retrain yet.'),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            AI Governance &amp; Human Oversight
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Audit AI recommendations, confidence scores, model versions, and human approval decisions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => retrainMutation.mutate()}
            disabled={retrainMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {retrainMutation.isPending ? 'Retraining...' : 'Retrain AI Model'}
          </button>
          <button
            type="button"
            onClick={() => autoTriageMutation.mutate()}
            disabled={autoTriageMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#135940] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {autoTriageMutation.isPending ? 'Running AI...' : 'Run AI Auto-Triage'}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
            <tr>
              <th className="px-4 py-3">Issue</th>
              <th className="px-4 py-3">AI Action</th>
              <th className="px-4 py-3">Confidence</th>
              <th className="px-4 py-3">Model</th>
              <th className="px-4 py-3">Human Review</th>
              <th className="px-4 py-3 text-right">Oversight</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EBE7]">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#68766F]">
                  <Bot className="mx-auto mb-1 h-5 w-5" />
                  No AI decision logs recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-[#176B4D]">{l.report_code}</div>
                    <div className="text-xs text-[#17231E]">{l.issue_title}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#17231E]">
                    {l.action_type} ({l.recommended_priority ?? '—'})
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#68766F]">
                    {l.confidence != null ? `${Math.round(l.confidence * 100)}%` : '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#68766F]">{l.model_version}</td>
                  <td className="px-4 py-3 text-xs capitalize text-[#17231E]">{l.human_decision}</td>
                  <td className="px-4 py-3 text-right">
                    {l.human_decision === 'pending' && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewMutation.mutate({ id: l.id, decision: 'approved' })}
                          className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewMutation.mutate({ id: l.id, decision: 'rejected' })}
                          className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-[#D94B4B]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Override
                        </button>
                      </div>
                    )}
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
