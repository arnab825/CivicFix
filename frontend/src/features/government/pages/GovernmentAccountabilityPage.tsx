import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, Scale, Settings2, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import type { Issue } from '@/types';

interface AccountabilityResponse {
  counts: {
    sla_exceeded: number;
    approaching_deadline: number;
    disputed_resolutions: number;
    reopened_issues: number;
  };
  flagged_issues: {
    id: string;
    report_code: string;
    title: string;
    status: string;
    severity: string;
    department: string;
    verification_status?: string | null;
    dispute_reason?: string | null;
  }[];
  escalations: {
    id: string;
    issue_id: string;
    report_code: string;
    level: string;
    reason: string;
    status: string;
    created_at: string;
  }[];
}

export function GovernmentAccountabilityPage() {
  const queryClient = useQueryClient();
  const [issueId, setIssueId] = useState('');
  const [level, setLevel] = useState<'supervisor' | 'department_head' | 'gov_admin'>('gov_admin');
  const [reason, setReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['government-accountability'],
    queryFn: async () => (await api.get<AccountabilityResponse>('/government/accountability')).data,
  });
  const { data: issues = [] } = useQuery({
    queryKey: ['admin-issues'],
    queryFn: async () => (await api.get<Issue[]>('/issues')).data,
  });

  const escalateMutation = useMutation({
    mutationFn: async () =>
      api.post('/government/escalations', { issue_id: issueId, level, reason: reason.trim() }),
    onSuccess: () => {
      toast.success('Escalation recorded.');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['government-accountability'] });
    },
    onError: () => toast.error('Failed to create escalation.'),
  });

  const resolveEscMutation = useMutation({
    mutationFn: async (id: string) =>
      api.patch(`/government/escalations/${id}`, {
        status: 'resolved',
        action_taken: 'Reviewed and resolved by Government Administrator',
      }),
    onSuccess: () => {
      toast.success('Escalation resolved.');
      queryClient.invalidateQueries({ queryKey: ['government-accountability'] });
    },
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  const counts = data?.counts;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Public Accountability &amp; Escalations
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Track SLA breaches, disputed citizen resolutions, reopened issues, and formal authority escalations.
          </p>
        </div>
        <Link
          to="/admin/sla"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
        >
          <Settings2 className="h-3.5 w-3.5 text-[#176B4D]" />
          Manage SLA Policies
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="SLA Exceeded" value={counts?.sla_exceeded ?? 0} icon={AlertTriangle} accent="red" />
        <StatCard title="Approaching Deadline" value={counts?.approaching_deadline ?? 0} icon={Clock} accent="amber" />
        <StatCard title="Disputed Resolutions" value={counts?.disputed_resolutions ?? 0} icon={Scale} accent="red" />
        <StatCard title="Reopened Issues" value={counts?.reopened_issues ?? 0} icon={ShieldAlert} accent="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!issueId || !reason.trim()) return;
            escalateMutation.mutate();
          }}
          className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-3 lg:col-span-4"
        >
          <h2 className="text-sm font-semibold text-[#17231E]">Record Formal Escalation</h2>
          <select
            required
            value={issueId}
            onChange={(e) => setIssueId(e.target.value)}
            className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="">Select issue...</option>
            {issues.map((i) => (
              <option key={i.id} value={i.id}>
                {i.report_code} — {i.title.slice(0, 40)}
              </option>
            ))}
          </select>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as typeof level)}
            className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="supervisor">Supervisor Review</option>
            <option value="department_head">Department Head</option>
            <option value="gov_admin">Government Administrator</option>
          </select>
          <textarea
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for escalation..."
            className="w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={escalateMutation.isPending}
            className="w-full rounded-lg bg-[#D94B4B] px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
          >
            Escalate Issue
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-8">
          <div className="border-b border-[#E5EBE7] px-5 py-3.5 text-sm font-semibold text-[#17231E]">
            Escalation Log ({data?.escalations.length ?? 0})
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {(data?.escalations ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#68766F]">
                    No escalations recorded.
                  </td>
                </tr>
              ) : (
                data!.escalations.map((e) => (
                  <tr key={e.id} className="hover:bg-[#F8FAF9]">
                    <td className="px-4 py-3 font-mono text-xs text-[#176B4D]">{e.report_code}</td>
                    <td className="px-4 py-3 text-xs capitalize text-[#68766F]">
                      {e.level.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#17231E]">{e.reason}</td>
                    <td className="px-4 py-3 text-xs capitalize text-[#68766F]">{e.status}</td>
                    <td className="px-4 py-3 text-right">
                      {e.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => resolveEscMutation.mutate(e.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Resolve
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {(data?.flagged_issues.length ?? 0) > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          <div className="border-b border-[#E5EBE7] px-5 py-3.5 text-sm font-semibold text-[#17231E]">
            Flagged Issues Requiring Accountability Review ({data!.flagged_issues.length})
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {data!.flagged_issues.map((fi) => (
                <tr key={fi.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3 font-mono text-xs text-[#176B4D]">{fi.report_code}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#17231E]">{fi.title}</div>
                    {fi.dispute_reason && (
                      <div className="text-xs text-[#D94B4B]">Dispute: {fi.dispute_reason}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#68766F]">{fi.department}</td>
                  <td className="px-4 py-3 text-xs capitalize text-[#68766F]">
                    {fi.status.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setIssueId(fi.id);
                        setReason(fi.dispute_reason || `SLA / accountability review for ${fi.report_code}`);
                      }}
                      className="rounded-md border border-[#E5EBE7] px-2.5 py-1 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      Prepare Escalation
                    </button>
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
