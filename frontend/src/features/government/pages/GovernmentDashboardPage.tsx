import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  GitMerge,
  HardHat,
  Landmark,
  Map as MapIcon,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Wrench,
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
    pending_verification: number;
    awaiting_assignment: number;
    active_operations: number;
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
  recent_reports: {
    id: string;
    report_code: string;
    title: string;
    status: IssueStatus;
    severity: IssueSeverity;
    department: string;
    address?: string | null;
    created_at: string;
  }[];
  workforce_overview: {
    active_workers: number;
    pending_approval: number;
    available_workers: number;
    busy_workers: number;
    open_assignments: number;
  };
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
  const wf = data?.workforce_overview;

  return (
    <div className="space-y-4">
      {/* Header + Quick Actions */}
      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#17231E]">
            Municipal Command Centre
          </h1>
          <p className="text-xs text-[#68766F]">
            Actionable oversight across report triage, department performance, wards, workforce, and SLAs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            to="/admin/triage?tab=submitted"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
          >
            <Shield className="h-3.5 w-3.5" />
            Review Reports
          </Link>
          <Link
            to="/admin/triage?tab=verified"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#176B4D]" />
            Assign Workers
          </Link>
          <Link
            to="/admin/map"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <MapIcon className="h-3.5 w-3.5 text-[#176B4D]" />
            Operations Map
          </Link>
          <Link
            to="/admin/coordination"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <GitMerge className="h-3.5 w-3.5 text-[#176B4D]" />
            Dept Tasks
          </Link>
          <Link
            to="/admin/sla"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#D94B4B]" />
            Escalations
          </Link>
        </div>
      </div>

      {/* 6 Primary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Total Reports"
          value={kpis?.total_issues ?? 0}
          icon={FileText}
          accent="blue"
        />
        <StatCard
          title="Pending Verification"
          value={kpis?.pending_verification ?? 0}
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Awaiting Assignment"
          value={kpis?.awaiting_assignment ?? 0}
          icon={ShieldCheck}
          accent="blue"
        />
        <StatCard
          title="Active Operations"
          value={kpis?.active_operations ?? 0}
          icon={Wrench}
          accent="blue"
        />
        <StatCard
          title="Resolved Reports"
          value={kpis?.resolved_issues ?? 0}
          subtitle={`${kpis?.resolution_rate ?? 0}% rate`}
          icon={CheckCircle2}
          accent="green"
        />
        <StatCard
          title="Overdue SLA"
          value={kpis?.overdue_issues ?? 0}
          icon={AlertTriangle}
          accent="red"
        />
      </div>

      {/* Charts: Department Performance & Ward Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#176B4D]" />
              <h2 className="text-xs font-semibold text-[#17231E]">Department Performance</h2>
            </div>
            <Link to="/admin/departments" className="text-[11px] font-medium text-[#176B4D] hover:underline">
              Departments
            </Link>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.department_performance ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#68766F' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="total" name="Total" fill="#3977C5" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="resolved" name="Resolved" fill="#176B4D" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#176B4D]" />
              <h2 className="text-xs font-semibold text-[#17231E]">Ward-Level Distribution</h2>
            </div>
            <Link to="/admin/wards" className="text-[11px] font-medium text-[#176B4D] hover:underline">
              Manage Wards
            </Link>
          </div>
          <div className="h-48">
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

      {/* Critical Complaints & Recent Reports */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EBE7] px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#D94B4B]" />
              <h2 className="text-xs font-semibold text-[#17231E]">
                Critical &amp; High Complaints ({data?.critical_complaints?.length ?? 0})
              </h2>
            </div>
            <Link to="/admin/triage" className="text-[11px] font-medium text-[#176B4D] hover:underline">
              Open Triage
            </Link>
          </div>
          <div className="max-h-56 divide-y divide-[#E5EBE7] overflow-y-auto">
            {(data?.critical_complaints ?? []).length === 0 ? (
              <p className="px-4 py-5 text-xs text-[#68766F]">No open critical or high complaints.</p>
            ) : (
              data!.critical_complaints.map((c) => (
                <Link
                  key={c.id}
                  to={`/admin/issues/${c.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#F8FAF9]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-medium text-[#176B4D]">
                        {c.report_code}
                      </span>
                      <PriorityBadge severity={c.severity} />
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold text-[#17231E]">{c.title}</div>
                    {c.address && (
                      <div className="mt-0.5 truncate text-[11px] text-[#68766F]">{c.address}</div>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-[#68766F]">
                    {new Date(c.created_at).toLocaleDateString()}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EBE7] px-4 py-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#176B4D]" />
              <h2 className="text-xs font-semibold text-[#17231E]">Recent Reports</h2>
            </div>
            <Link to="/admin/triage" className="text-[11px] font-medium text-[#176B4D] hover:underline">
              All Reports
            </Link>
          </div>
          <div className="max-h-56 divide-y divide-[#E5EBE7] overflow-y-auto">
            {(data?.recent_reports ?? []).length === 0 ? (
              <p className="px-4 py-5 text-xs text-[#68766F]">No reports submitted yet.</p>
            ) : (
              data!.recent_reports.map((r) => (
                <Link
                  key={r.id}
                  to={`/admin/issues/${r.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#F8FAF9]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-medium text-[#176B4D]">
                        {r.report_code}
                      </span>
                      <StatusBadge status={r.status} />
                      <span className="text-[10px] text-[#68766F]">{r.department}</span>
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold text-[#17231E]">{r.title}</div>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#68766F]">
                    {new Date(r.created_at).toLocaleDateString()}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Field Workforce Overview & Recent Administrative Activity */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#E5EBE7] pb-2.5">
            <div className="flex items-center gap-2">
              <HardHat className="h-4 w-4 text-[#176B4D]" />
              <h2 className="text-xs font-semibold text-[#17231E]">Field Workforce Overview</h2>
            </div>
            <Link
              to="/admin/workforce"
              className="text-[11px] font-medium text-[#176B4D] hover:underline"
            >
              Manage Crew
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2">
              <div className="text-[10px] font-medium uppercase text-[#68766F]">Active Workers</div>
              <div className="mt-0.5 text-base font-semibold text-[#17231E]">
                {wf?.active_workers ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2">
              <div className="text-[10px] font-medium uppercase text-[#68766F]">Available</div>
              <div className="mt-0.5 text-base font-semibold text-[#176B4D]">
                {wf?.available_workers ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2">
              <div className="text-[10px] font-medium uppercase text-[#68766F]">Busy / Assigned</div>
              <div className="mt-0.5 text-base font-semibold text-[#17231E]">
                {wf?.busy_workers ?? 0}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2">
              <div className="text-[10px] font-medium uppercase text-[#68766F]">Pending Approval</div>
              <div className="mt-0.5 text-base font-semibold text-[#D99A27]">
                {wf?.pending_approval ?? 0}
              </div>
            </div>
          </div>
          {(wf?.pending_approval ?? 0) > 0 && (
            <Link
              to="/admin/users"
              className="mt-3 block rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-center text-[11px] font-medium text-[#D99A27] hover:bg-amber-100"
            >
              Review {wf!.pending_approval} pending worker approval(s) in User Management
            </Link>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EBE7] px-4 py-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#176B4D]" />
              <h2 className="text-xs font-semibold text-[#17231E]">Recent Administrative Activity</h2>
            </div>
            <Link
              to="/admin/audit-logs"
              className="text-[11px] font-medium text-[#176B4D] hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="max-h-52 divide-y divide-[#E5EBE7] overflow-y-auto">
            {(data?.recent_activity ?? []).length === 0 ? (
              <p className="px-4 py-5 text-xs text-[#68766F]">No recent activity recorded.</p>
            ) : (
              data!.recent_activity.map((act) => (
                <div key={act.id} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span className="font-mono font-medium text-[#176B4D]">{act.action}</span>
                  <span className="text-[#68766F]">{new Date(act.created_at).toLocaleString()}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
