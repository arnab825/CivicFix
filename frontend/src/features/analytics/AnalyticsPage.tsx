import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { Issue, IssueCategory } from '@/types';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface DashboardResponse {
  summary: {
    total_issues: number;
    pending_issues: number;
    verified_issues: number;
    assigned_issues: number;
    in_progress_issues: number;
    resolved_issues: number;
    overdue_issues: number;
    avg_resolution_hours: number | null;
  };
  performance: {
    resolved_count: number;
    avg_hours: number | null;
    median_hours: number | null;
    fastest_hours: number | null;
    longest_hours: number | null;
    resolution_rate: number;
    overdue_count: number;
  };
  by_category: { category: string; count: number }[];
  by_status: { status: string; count: number }[];
  by_priority: { priority: string; count: number }[];
  by_department: { department: string; total: number; resolved: number }[];
  monthly_trends: { month: string; count: number }[];
  insights: string[];
  recent_issues: Issue[];
}

const PIE_COLORS = ['#176B4D', '#2E8B68', '#3977C5', '#D99A27', '#D94B4B', '#68766F'];

export function AnalyticsPage() {
  const { profile } = useAuthStore();
  const role = profile?.role ?? 'citizen';
  const isAdmin = role === 'administrator';
  const isWorker = role === 'field_worker';
  const isCitizen = role === 'citizen';

  const [dateRange, setDateRange] = useState('all');
  const [categoryId, setCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<IssueCategory[]>('/categories')).data,
  });

  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['analytics-dashboard', dateRange, categoryId, statusFilter, severityFilter, profile?.id, role],
    queryFn: async () => {
      const params: Record<string, string> = { date_range: dateRange };
      if (categoryId) params.category_id = categoryId;
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      return (await api.get<DashboardResponse>('/analytics/dashboard', { params })).data;
    },
  });

  const { data: aiInsights } = useQuery({
    queryKey: ['ml-analytics-insights', profile?.id, role],
    queryFn: async () =>
      (
        await api.get<{
          predicted_next_month_reports: number;
          top_hotspot_category: string | null;
          bottleneck_summary: string;
          recommendations: string[];
          model_samples: number;
          model_categories: number;
          trained_at: string;
        }>('/ml/analytics-insights')
      ).data,
    enabled: isAdmin || isWorker,
  });

  const retrainMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post<{
          total_samples: number;
          db_samples: number;
          categories_learned: number;
        }>('/ml/retrain')
      ).data,
    onSuccess: (res) => {
      toast.success(
        `AI model retrained on ${res.total_samples} samples (${res.db_samples} live DB reports).`,
      );
      queryClient.invalidateQueries({ queryKey: ['ml-analytics-insights'] });
    },
    onError: () => toast.error('Failed to retrain AI model.'),
  });

  const handleReset = () => {
    setDateRange('all');
    setCategoryId('');
    setStatusFilter('');
    setSeverityFilter('');
  };

  const handleExportCsv = () => {
    if (!data?.recent_issues?.length) return;
    const headers = ['Code', 'Title', 'Category', 'Severity', 'Status', 'Address', 'Created'];
    const rows = data.recent_issues.map((i) => [
      i.report_code,
      `"${i.title.replace(/"/g, '""')}"`,
      i.category?.name ?? '',
      i.severity,
      i.status,
      `"${(i.address ?? '').replace(/"/g, '""')}"`,
      new Date(i.created_at).toISOString(),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civicfix-analytics-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <LoadingSkeleton rows={6} />;

  const summary = data?.summary;
  const perf = data?.performance;
  const hasIssues = (summary?.total_issues ?? 0) > 0;

  const headerMeta = isAdmin
    ? {
        title: 'Municipal Analytics & Governance',
        subtitle:
          'Monitor platform-wide reporting volume, department workload, SLA compliance, and resolution trends.',
      }
    : isWorker
      ? {
          title: 'Field Performance & Workload',
          subtitle:
            'Track your assigned field tasks, completion rate, priority mix, and resolution turnaround.',
        }
      : {
          title: 'My Reporting Insights',
          subtitle:
            'Understand your personal reporting activity, track complaint progress, and see your civic impact.',
        };

  return (
    <div className="space-y-6">
      {/* 1. Role-specific Header & Primary Action */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">{headerMeta.title}</h1>
          <p className="mt-1 text-sm text-[#68766F]">{headerMeta.subtitle}</p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!hasIssues}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-white px-4 py-2 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        )}
        {isWorker && (
          <Link
            to="/worker"
            className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68]"
          >
            <Wrench className="h-4 w-4" />
            Open My Assignments
          </Link>
        )}
        {isCitizen && (
          <Link
            to="/report"
            className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68]"
          >
            <FilePlus2 className="h-4 w-4" />
            Report New Issue
          </Link>
        )}
      </div>

      {/* 2. Filter Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5EBE7] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="block text-xs font-medium text-[#68766F]">Date Range</label>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Time</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="6m">Last 6 Months</option>
            <option value="12m">Last 12 Months</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#68766F]">Category</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#68766F]">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            {!isWorker && <option value="submitted">Submitted</option>}
            {!isWorker && <option value="under_review">Under Review</option>}
            {!isWorker && <option value="verified">Verified</option>}
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#68766F]">Priority</label>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-sm font-medium text-[#17231E] hover:bg-[#E8F1EC]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      </div>

      {/* 3. Role-specific KPI Summary Cards */}
      {isAdmin && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Total Platform Reports" value={summary?.total_issues ?? 0} icon={FileText} accent="blue" />
          <StatCard title="Pending Triage" value={summary?.pending_issues ?? 0} icon={Clock} accent="amber" />
          <StatCard
            title="Active Operations"
            value={
              (summary?.verified_issues ?? 0) +
              (summary?.assigned_issues ?? 0) +
              (summary?.in_progress_issues ?? 0)
            }
            subtitle={`${summary?.overdue_issues ?? 0} overdue`}
            icon={ShieldAlert}
            accent="blue"
          />
          <StatCard
            title="Platform Resolved"
            value={summary?.resolved_issues ?? 0}
            subtitle={`${perf?.resolution_rate ?? 0}% resolution rate`}
            icon={CheckCircle2}
            accent="green"
          />
        </div>
      )}

      {isWorker && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Assigned to Me" value={summary?.total_issues ?? 0} icon={ClipboardList} accent="blue" />
          <StatCard title="Pending Acceptance" value={summary?.assigned_issues ?? 0} icon={Clock} accent="amber" />
          <StatCard title="Active In Progress" value={summary?.in_progress_issues ?? 0} icon={Wrench} accent="blue" />
          <StatCard
            title="Completed Tasks"
            value={summary?.resolved_issues ?? 0}
            subtitle={`${perf?.resolution_rate ?? 0}% completion rate`}
            icon={CheckCircle2}
            accent="green"
          />
        </div>
      )}

      {isCitizen && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="My Total Reports" value={summary?.total_issues ?? 0} icon={FileText} accent="blue" />
          <StatCard
            title="Awaiting Verification"
            value={(summary?.pending_issues ?? 0) + (summary?.verified_issues ?? 0)}
            icon={Clock}
            accent="amber"
          />
          <StatCard
            title="Being Fixed"
            value={(summary?.assigned_issues ?? 0) + (summary?.in_progress_issues ?? 0)}
            icon={Wrench}
            accent="blue"
          />
          <StatCard
            title="My Resolved Reports"
            value={summary?.resolved_issues ?? 0}
            subtitle={`${perf?.resolution_rate ?? 0}% resolved`}
            icon={CheckCircle2}
            accent="green"
          />
        </div>
      )}

      {!hasIssues ? (
        <EmptyState
          icon={isWorker ? Wrench : FileText}
          title={isWorker ? 'No assigned tasks yet' : 'No matching reports'}
          description={
            isWorker
              ? 'Tasks assigned to you by an administrator will appear in your workload analytics.'
              : isCitizen
                ? 'You have not submitted any reports matching these filters yet.'
                : 'No reports match the selected filters.'
          }
          action={
            isCitizen ? (
              <Link
                to="/report"
                className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
              >
                Submit Your First Issue
              </Link>
            ) : isWorker ? (
              <Link
                to="/worker"
                className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white"
              >
                Go to My Assignments
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* 4. Role-specific Charts */}
          {isAdmin && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">
                  Department Workload (Total vs Resolved)
                </h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.by_department ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                      <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#68766F' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="total" name="Total" fill="#3977C5" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="resolved" name="Resolved" fill="#176B4D" radius={[4, 4, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Monthly Report Trends</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data?.monthly_trends ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#68766F' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="count" stroke="#176B4D" strokeWidth={2.5} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Issues by Category</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.by_category ?? []} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                      <YAxis dataKey="category" type="category" width={120} tick={{ fontSize: 11, fill: '#17231E' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#176B4D" radius={[0, 4, 4, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Status Distribution</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data?.by_status ?? []}
                        dataKey="count"
                        nameKey="status"
                        innerRadius={50}
                        outerRadius={85}
                        paddingAngle={2}
                      >
                        {(data?.by_status ?? []).map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {isWorker && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Assigned Tasks by Priority</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.by_priority ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                      <XAxis dataKey="priority" tick={{ fontSize: 11, fill: '#68766F' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2E8B68" radius={[4, 4, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Tasks by Category</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.by_category ?? []} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                      <YAxis dataKey="category" type="category" width={120} tick={{ fontSize: 11, fill: '#17231E' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#176B4D" radius={[0, 4, 4, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {isCitizen && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">My Reports by Category</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.by_category ?? []} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE7" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#68766F' }} />
                      <YAxis dataKey="category" type="category" width={120} tick={{ fontSize: 11, fill: '#17231E' }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#176B4D" radius={[0, 4, 4, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
                <h2 className="mb-4 text-sm font-semibold text-[#17231E]">Status of My Reports</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data?.by_status ?? []}
                        dataKey="count"
                        nameKey="status"
                        innerRadius={50}
                        outerRadius={85}
                        paddingAngle={2}
                      >
                        {(data?.by_status ?? []).map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* 5. Resolution Performance & Role-Specific Insights */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
              <h2 className="text-sm font-semibold text-[#17231E]">
                {isWorker
                  ? 'My Turnaround Speed'
                  : isAdmin
                    ? 'SLA & Resolution Performance'
                    : 'Resolution Speed on My Reports'}
              </h2>
              {perf && perf.resolved_count > 0 ? (
                <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                  <div className="rounded-lg bg-[#F8FAF9] p-3">
                    <div className="text-xs text-[#68766F]">Average Resolution</div>
                    <div className="mt-1 font-semibold text-[#17231E]">{perf.avg_hours}h</div>
                  </div>
                  <div className="rounded-lg bg-[#F8FAF9] p-3">
                    <div className="text-xs text-[#68766F]">Median Resolution</div>
                    <div className="mt-1 font-semibold text-[#17231E]">{perf.median_hours}h</div>
                  </div>
                  <div className="rounded-lg bg-[#F8FAF9] p-3">
                    <div className="text-xs text-[#68766F]">Fastest Resolution</div>
                    <div className="mt-1 font-semibold text-[#176B4D]">{perf.fastest_hours}h</div>
                  </div>
                  <div className="rounded-lg bg-[#F8FAF9] p-3">
                    <div className="text-xs text-[#68766F]">Based on</div>
                    <div className="mt-1 font-semibold text-[#17231E]">{perf.resolved_count} resolved</div>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-[#68766F]">
                  Not enough resolved {isWorker ? 'tasks' : 'reports'} to calculate this metric yet.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[#176B4D]" />
                <h2 className="text-sm font-semibold text-[#17231E]">
                  {isWorker ? 'Workload Insights' : isAdmin ? 'Governance Insights' : 'Personal Insights'}
                </h2>
              </div>
              <ul className="mt-3 space-y-2 text-sm text-[#68766F]">
                {(data?.insights ?? []).map((ins, i) => (
                  <li key={i} className="rounded-lg bg-[#F8FAF9] px-3 py-2 text-[#17231E]">
                    {ins}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 5b. AI Predictive Insights & Model Training */}
          {aiInsights && (
            <div className="rounded-xl border border-[#176B4D]/25 bg-gradient-to-br from-[#E8F1EC]/60 via-white to-white p-5 shadow-2xs space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#176B4D]" />
                  <h2 className="text-sm font-semibold text-[#17231E]">
                    AI Predictive Forecast &amp; Model Intelligence
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-[#68766F]">
                    Classifier: <strong className="text-[#17231E]">{aiInsights.model_samples}</strong> samples ·{' '}
                    <strong className="text-[#17231E]">{aiInsights.model_categories}</strong> categories
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={retrainMutation.isPending}
                      onClick={() => retrainMutation.mutate()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {retrainMutation.isPending ? 'Training...' : 'Retrain AI Model'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E5EBE7] bg-white p-3">
                  <div className="text-xs text-[#68766F]">Next Month Forecast</div>
                  <div className="mt-1 text-lg font-bold text-[#176B4D]">
                    ~{aiInsights.predicted_next_month_reports} reports
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5EBE7] bg-white p-3">
                  <div className="text-xs text-[#68766F]">Top Hotspot Category</div>
                  <div className="mt-1 text-sm font-semibold text-[#17231E]">
                    {aiInsights.top_hotspot_category ?? '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E5EBE7] bg-white p-3">
                  <div className="text-xs text-[#68766F]">Bottleneck Alert</div>
                  <div className="mt-1 text-xs font-medium text-[#17231E]">
                    {aiInsights.bottleneck_summary}
                  </div>
                </div>
              </div>

              {aiInsights.recommendations.length > 0 && (
                <ul className="space-y-1.5 text-xs text-[#17231E]">
                  {aiInsights.recommendations.map((rec, i) => (
                    <li key={i} className="rounded-md bg-white/80 px-3 py-2 border border-[#E5EBE7]">
                      • {rec}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 6. Role-specific Recent Activity Table */}
          <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
            <div className="border-b border-[#E5EBE7] px-5 py-4">
              <h2 className="text-sm font-semibold text-[#17231E]">
                {isWorker
                  ? 'My Assigned Work Log'
                  : isAdmin
                    ? 'Recent Platform Activity'
                    : 'My Recent Reports'}
              </h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">{isWorker ? 'Location' : 'Category'}</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">{isWorker ? 'Assigned' : 'Reported'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE7]">
                {(data?.recent_issues ?? []).map((issue) => (
                  <tr key={issue.id} className="hover:bg-[#F8FAF9]">
                    <td className="px-4 py-3 font-mono text-xs text-[#68766F]">
                      <Link to={`/issues/${issue.id}`} className="hover:text-[#176B4D] hover:underline">
                        {issue.report_code}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#17231E]">{issue.title}</td>
                    <td className="px-4 py-3 text-xs text-[#68766F]">
                      {isWorker ? (issue.address ?? 'No address') : (issue.category?.name ?? '—')}
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge severity={issue.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={issue.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#68766F]">
                      {new Date(issue.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
