import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { Issue } from '@/types';
import { MapPanel } from '@/components/map/MapPanel';

export function FullMapPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const { data: issues = [] } = useQuery({
    queryKey: ['full-map-issues', search, status],
    queryFn: async () => {
      const params: Record<string, string> = { limit: '100' };
      if (search) params.search = search;
      if (status) params.status = status;
      return (await api.get<Issue[]>('/issues', { params })).data;
    },
  });

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#17231E]">
          Interactive Public Issue Map
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Click any marker to inspect report details, status, and severity.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by keyword, code, or street..."
            className="w-full rounded-lg border border-[#E5EBE7] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#176B4D] focus:outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E]"
        >
          <option value="">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="verified">Verified</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      <MapPanel issues={issues} height="560px" />
    </div>
  );
}
