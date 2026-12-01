import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Issue } from '@/types';
import { MapPanel } from '@/components/map/MapPanel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

export function AdminMapPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  const { data: issues = [], isLoading } = useQuery({
    queryKey: ['admin-issues'],
    queryFn: async () => (await api.get<Issue[]>('/issues')).data,
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  const filtered = issues.filter((i) => {
    if (statusFilter && i.status !== statusFilter) return false;
    if (severityFilter && i.severity !== severityFilter) return false;
    return true;
  });

  const center: [number, number] =
    filtered.length > 0 ? [filtered[0].latitude, filtered[0].longitude] : [22.5726, 88.3639];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Operations Map
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Geospatial overview of all reported civic issues across municipal zones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E]"
          >
            <option value="">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="verified">Verified</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E]"
          >
            <option value="">All Severities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      <MapPanel issues={filtered} center={center} zoom={12} height="420px" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, 9).map((issue) => (
          <Link
            key={issue.id}
            to={`/admin/issues/${issue.id}`}
            className="rounded-xl border border-[#E5EBE7] bg-white p-4 shadow-2xs transition-colors hover:border-[#176B4D]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-[#68766F]">{issue.report_code}</span>
              <div className="flex items-center gap-1.5">
                <PriorityBadge severity={issue.severity} />
                <StatusBadge status={issue.status} />
              </div>
            </div>
            <div className="mt-2 line-clamp-1 text-sm font-semibold text-[#17231E]">
              {issue.title}
            </div>
            <div className="mt-1 line-clamp-1 text-xs text-[#68766F]">
              {issue.address ?? 'No address'}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
