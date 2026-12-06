import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Landmark,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import type { IssueSeverity, IssueStatus } from '@/types';

interface GovDashboardData {
  kpis: {
    total_issues: number;
    resolved_issues: number;
    pending_issues: number;
    overdue_issues: number;
    resolution_rate: number;
    avg_resolution_hours: number | null;
  };
  department_performance: { department: string; total: number; resolved: number; pending: number }[];
  ward_distribution: { ward: string; count: number }[];
  critical_complaints: {
    id: string;
    report_code: string;
    title: string;
    status: IssueStatus;
    severity: IssueSeverity;
    address?: string | null;
    created_at: string;
  }[];
  recent_activity: { id: string; action: string; entity_type: string; created_at: string }[];
}

export function GovernmentDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['government-dashboard'],
    queryFn: async () => (await api.get<GovDashboardData>('/government/dashboard')).data,
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  if (isError) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#D94B4B]">
        <span>Failed to load operations overview.</span>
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

  const kpis = data?.kpis;

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Municipal Command Centre
          </h1>
          <p className="text-xs text-[#68766F]">
            Live cross-department oversight, ward distribution, SLA health, and critical alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <Shield className="h-3.5 w-3.5 text-[#176B4D]" />
            Triage Queue
          </Link>
          <Link
            to="/government/reports"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#176B4D]" />
            Export Reports
          </Link>
          <Link
            to="/government/accountability"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Escalations
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard title="Total Reported" value={kpis?.total_issues ?? 0} icon={FileText} accent="blue" />
        <StatCard
          title="Resolved"
          value={kpis?.resolved_issues ?? 0}
          subtitle={`${kpis?.resolution_rate ?? 0}% resolution rate`}
          icon={CheckCircle2}
          accent="green"
        />
        <StatCard
          title="Pending Open"
          value={kpis?.pending_issues ?? 0}
          subtitle={
            kpis?.avg_resolution_hours != null ? `Avg ${kpis.avg_resolution_hours}h turnaround` : undefined
          }
          icon={Clock}
          accent="amber"
        />
        <StatCard title="SLA Overdue" value={kpis?.overdue_issues ?? 0} icon={AlertTriangle} accent="red" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#176B4D]" />
            <h2 className="text-sm font-semibold text-[#17231E]">Department Performance</h2>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.department_performance ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#68766F' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Total" fill="#3977C5" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="resolved" name="Resolved" fill="#176B4D" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <div className="mb-4 flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[#176B4D]" />
            <h2 className="text-sm font-semibold text-[#17231E]">Ward-Level Distribution</h2>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.ward_distribution ?? []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                <YAxis dataKey="ward" type="category" width={120} tick={{ fontSize: 11, fill: '#17231E' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2E8B68" radius={[0, 4, 4, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-[#E5EBE7] px-5 py-4">
            <ShieldAlert className="h-4 w-4 text-[#D94B4B]" />
            <h2 className="text-sm font-semibold text-[#17231E]">
              Critical &amp; High Infrastructure Complaints
            </h2>
          </div>
          <div className="divide-y divide-[#E5EBE7]">
            {(data?.critical_complaints ?? []).length === 0 ? (
              <p className="px-5 py-6 text-xs text-[#68766F]">No open critical or high complaints.</p>
            ) : (
              data!.critical_complaints.map((c) => (
                <Link
                  key={c.id}
                  to={`/admin/issues/${c.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#F8FAF9]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[#176B4D]">{c.report_code}</span>
                      <PriorityBadge severity={c.severity} />
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="mt-1 truncate text-sm font-medium text-[#17231E]">{c.title}</div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[#E5EBE7] px-5 py-4">
            <Activity className="h-4 w-4 text-[#176B4D]" />
            <h2 className="text-sm font-semibold text-[#17231E]">Recent Administrative Activity</h2>
          </div>
          <div className="divide-y divide-[#E5EBE7]">
            {(data?.recent_activity ?? []).map((act) => (
              <div key={act.id} className="flex items-center justify-between px-5 py-3 text-xs">
                <span className="font-mono font-medium text-[#176B4D]">{act.action}</span>
                <span className="text-[#68766F]">{new Date(act.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
