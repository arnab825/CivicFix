import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { AnalyticsSummary, AnalyticsTrends } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

export function ImpactPage() {
  const { data: summary, isLoading } = useQuery({
    queryKey: ['impact-summary'],
    queryFn: async () => (await api.get<AnalyticsSummary>('/analytics/summary')).data,
  });

  const { data: trends } = useQuery({
    queryKey: ['impact-trends'],
    queryFn: async () => (await api.get<AnalyticsTrends>('/analytics/trends')).data,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-14 sm:px-6 lg:px-8">
      <div>
        <span className="inline-block rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
          Live Platform Metrics (Demo Seeded)
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#17231E]">
          Platform Impact &amp; Statistics
        </h1>
        <p className="mt-2 text-sm text-[#68766F]">
          All figures below are computed directly from the PostgreSQL database.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#176B4D] bg-white p-5">
          <div className="text-xs font-medium text-[#68766F]">Reports Submitted</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#17231E]">
            {summary?.total_issues ?? '—'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#2E8B68] bg-white p-5">
          <div className="text-xs font-medium text-[#68766F]">Reports Resolved</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#176B4D]">
            {summary?.resolved_issues ?? '—'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#3977C5] bg-white p-5">
          <div className="text-xs font-medium text-[#68766F]">Departments</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#17231E]">
            {trends?.by_department.length ?? '—'}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#D99A27] bg-white p-5">
          <div className="text-xs font-medium text-[#68766F]">Avg Resolution Time</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#17231E]">
            {summary?.avg_resolution_hours ? `${summary.avg_resolution_hours}h` : 'N/A'}
          </div>
        </div>
      </div>
    </div>
  );
}
