import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, GitMerge, Plus, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Department, Issue, Profile } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface CoordinationItem {
  id: string;
  issue_id: string;
  report_code: string;
  issue_title: string;
  department_name: string;
  role_type: string;
  worker_name?: string | null;
  task_description: string;
  deadline?: string | null;
  status: string;
}

export function GovernmentCoordinationPage() {
  const queryClient = useQueryClient();
  const [issueId, setIssueId] = useState('');
  const [deptId, setDeptId] = useState('');
  const [roleType, setRoleType] = useState<'primary' | 'supporting'>('supporting');
  const [workerId, setWorkerId] = useState('');
  const [taskDesc, setTaskDesc] = useState('');

  const { data: coords = [], isLoading } = useQuery({
    queryKey: ['government-coordinations'],
    queryFn: async () => (await api.get<CoordinationItem[]>('/government/coordinations')).data,
  });
  const { data: issues = [] } = useQuery({
    queryKey: ['admin-issues'],
    queryFn: async () => (await api.get<Issue[]>('/issues')).data,
  });
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<Department[]>('/departments')).data,
  });
  const { data: workers = [] } = useQuery({
    queryKey: ['field-workers'],
    queryFn: async () => (await api.get<Profile[]>('/users', { params: { role: 'field_worker' } })).data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post('/government/coordinations', {
        issue_id: issueId,
        department_id: deptId,
        role_type: roleType,
        assigned_worker_id: workerId || null,
        task_description: taskDesc.trim(),
      }),
    onSuccess: () => {
      toast.success('Department coordination task added.');
      setTaskDesc('');
      queryClient.invalidateQueries({ queryKey: ['government-coordinations'] });
    },
    onError: () => toast.error('Failed to add coordination task.'),
  });

  const completeMutation = useMutation({
    mutationFn: async (id: string) =>
      api.patch(`/government/coordinations/${id}`, { status: 'completed' }),
    onSuccess: () => {
      toast.success('Supporting task marked completed.');
      queryClient.invalidateQueries({ queryKey: ['government-coordinations'] });
    },
  });

  const aiDraftMutation = useMutation({
    mutationFn: async () => {
      const deptName = departments.find((d) => d.id === deptId)?.name;
      return (
        await api.post<{ text: string; source: string }>('/ml/draft-text', {
          mode: 'coordination_task',
          issue_id: issueId || null,
          department_name: deptName || null,
          draft: taskDesc.trim() || null,
        })
      ).data;
    },
    onSuccess: (res) => {
      setTaskDesc(res.text);
      toast.success(res.source === 'gemini' ? 'Task drafted with Gemini AI.' : 'Task drafted.');
    },
    onError: () => toast.error('Could not generate AI draft.'),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Interdepartmental Coordination
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Coordinate primary and supporting departments on shared issues. Issues cannot close until all supporting tasks complete.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!issueId || !deptId || !taskDesc.trim()) return;
            createMutation.mutate();
          }}
          className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-3 lg:col-span-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
            <GitMerge className="h-4 w-4 text-[#176B4D]" />
            <span>Assign Department Task</span>
          </div>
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
            required
            value={deptId}
            onChange={(e) => setDeptId(e.target.value)}
            className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="">Select department...</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={roleType}
            onChange={(e) => setRoleType(e.target.value as 'primary' | 'supporting')}
            className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="supporting">Supporting Department</option>
            <option value="primary">Primary Department</option>
          </select>
          <select
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="">Optional worker...</option>
            {workers.filter((w) => w.is_active).map((w) => (
              <option key={w.id} value={w.id}>
                {w.full_name}
              </option>
            ))}
          </select>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#68766F]">Task Description</span>
              <button
                type="button"
                disabled={!issueId || aiDraftMutation.isPending}
                onClick={() => aiDraftMutation.mutate()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#176B4D] hover:underline disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiDraftMutation.isPending ? 'Drafting...' : 'AI Draft / Polish'}
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Describe required department work (or click AI Draft / Polish)..."
              className="w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Coordination Task
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-8">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Issue</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {coords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#68766F]">
                    No cross-department tasks created yet.
                  </td>
                </tr>
              ) : (
                coords.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAF9]">
                    <td className="px-4 py-3 font-mono text-xs text-[#176B4D]">{c.report_code}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-semibold text-[#17231E]">{c.department_name}</div>
                      <div className="text-[11px] capitalize text-[#68766F]">{c.role_type}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#17231E]">{c.task_description}</td>
                    <td className="px-4 py-3 text-xs capitalize text-[#68766F]">{c.status}</td>
                    <td className="px-4 py-3 text-right">
                      {c.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => completeMutation.mutate(c.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete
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
    </div>
  );
}
