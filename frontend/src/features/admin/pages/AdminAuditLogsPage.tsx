import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface AuditLogItem {
  id: string;
  actor_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export function AdminAuditLogsPage() {
  const [search, setSearch] = useState('');

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get<AuditLogItem[]>('/audit-logs')).data,
  });

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.entity_type.toLowerCase().includes(q) ||
      JSON.stringify(l.details ?? {}).toLowerCase().includes(q)
    );
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            System Audit Logs
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Immutable governance trail of triage decisions, assignments, and role changes.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter action, entity, details..."
            className="w-full rounded-lg border border-[#E5EBE7] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#176B4D] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EBE7]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#68766F]">
                  <ScrollText className="mx-auto mb-2 h-6 w-6 text-[#68766F]" />
                  No audit log entries found.
                </td>
              </tr>
            ) : (
              filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#F8FAF9]">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-[#68766F]">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-md bg-[#E8F1EC] px-2 py-0.5 font-mono text-xs font-medium text-[#176B4D]">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-[#17231E]">
                    {log.entity_type}
                    {log.entity_id && (
                      <span className="ml-1.5 font-mono text-[11px] text-[#68766F]">
                        ({log.entity_id.slice(0, 8)}…)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#68766F]">
                    {log.details ? JSON.stringify(log.details) : '—'}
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
