import { CheckCircle2 } from 'lucide-react';
import type { IssueStatusHistory } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';

export function IssueTimeline({ history }: { history: IssueStatusHistory[] }) {
  if (!history || history.length === 0) {
    return (
      <p className="text-sm text-[#68766F]">No status history recorded yet.</p>
    );
  }

  // Sort strictly chronologically, then collapse consecutive duplicate statuses
  const sorted = [...history].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const deduped = sorted.filter(
    (item, idx) => idx === 0 || item.to_status !== sorted[idx - 1].to_status,
  );

  return (
    <ol className="space-y-0">
      {deduped.map((item, idx) => {
        const isLast = idx === deduped.length - 1;
        return (
          <li key={item.id} className="relative flex gap-3.5 pb-6 last:pb-0">
            {/* Connector line between this dot and the next */}
            <div className="flex flex-col items-center">
              <span className="z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-[#176B4D] ring-4 ring-white">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>
              {!isLast && <span className="mt-1 w-px flex-1 bg-[#DCE5DF]" aria-hidden="true" />}
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={item.to_status} />
                <span className="text-xs text-[#68766F]">
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </div>
              {item.note && (
                <p className="mt-1.5 text-sm text-[#68766F]">{item.note}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
