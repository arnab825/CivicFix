import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Clock, HardHat, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface DepartmentOption {
  id: string;
  name: string;
}

interface WorkforceResponse {
  active_workers: number;
  pending_approval: number;
  workers: {
    id: string;
    full_name: string;
    email: string;
    avatar_url?: string | null;
    department_id?: string | null;
    department: string;
    is_active: boolean;
    availability: string;
    active_assignments: number;
    completed_assignments: number;
    complexity_weighted_load: number;
  }[];
}

export function GovernmentWorkforcePage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['government-workforce'],
    queryFn: async () => (await api.get<WorkforceResponse>('/government/workforce')).data,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<DepartmentOption[]>('/departments')).data,
  });

  const assignDeptMutation = useMutation({
    mutationFn: async ({ workerId, departmentId }: { workerId: string; departmentId: string }) =>
      api.patch(`/users/${workerId}/role`, {
        role: 'field_worker',
        department_id: departmentId || null,
      }),
    onSuccess: () => {
      toast.success('Worker department updated.');
      queryClient.invalidateQueries({ queryKey: ['government-workforce'] });
    },
    onError: () => toast.error('Failed to update worker department.'),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  const workers = data?.workers ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Government Workforce Management
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Monitor field crew availability, complexity-weighted workload, and completion history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <Users className="h-3.5 w-3.5 text-[#176B4D]" />
            Users &amp; Approvals
          </Link>
          <Link
            to="/admin/departments"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <Building2 className="h-3.5 w-3.5 text-[#176B4D]" />
            Departments
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard title="Active Field Workers" value={data?.active_workers ?? 0} icon={HardHat} accent="green" />
        <StatCard title="Awaiting Approval" value={data?.pending_approval ?? 0} icon={Clock} accent="amber" />
        <StatCard
          title="Total Completed Tasks"
          value={workers.reduce((sum, w) => sum + w.completed_assignments, 0)}
          icon={CheckCircle2}
          accent="blue"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
            <tr>
              <th className="px-4 py-3">Worker</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Availability</th>
              <th className="px-4 py-3">Active / Completed</th>
              <th className="px-4 py-3">Complexity Load</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EBE7]">
            {workers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#68766F]">
                  <Users className="mx-auto mb-1 h-5 w-5" />
                  No field workers registered.
                </td>
              </tr>
            ) : (
              workers.map((w) => (
                <tr key={w.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {w.avatar_url ? (
                        <img
                          src={w.avatar_url}
                          alt={w.full_name}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-full object-cover border border-[#E5EBE7]"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                          {w.full_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="font-medium text-[#17231E]">{w.full_name}</div>
                        <div className="text-xs text-[#68766F]">{w.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#68766F]">
                    <select
                      aria-label={`Assign department for ${w.full_name}`}
                      value={w.department_id ?? ''}
                      onChange={(e) =>
                        assignDeptMutation.mutate({ workerId: w.id, departmentId: e.target.value })
                      }
                      disabled={assignDeptMutation.isPending}
                      className="rounded-lg border border-[#E5EBE7] bg-white py-1.5 pl-2.5 pr-8 text-xs font-medium text-[#17231E] focus:border-[#176B4D] focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        w.availability === 'Available'
                          ? 'bg-[#E8F1EC] text-[#176B4D]'
                          : w.availability === 'Busy'
                            ? 'bg-amber-50 text-[#D99A27]'
                            : 'bg-slate-100 text-[#68766F]'
                      }`}
                    >
                      {w.availability}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#17231E]">
                    {w.active_assignments} active · {w.completed_assignments} completed
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#176B4D]">
                    {w.complexity_weighted_load} pts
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
