import { CheckCircle2 } from 'lucide-react';
import type { IssueStatusHistory } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';

export function IssueTimeline({ history }: { history: IssueStatusHistory[] }) {
  if (!history || history.length === 0) {
    return (
      <p className="text-sm text-[#68766F]">No status history recorded yet.</p>
    );
  }

  return (
    <ol className="relative space-y-5 border-l border-[#E5EBE7] pl-5">
      {history.map((item) => (
        <li key={item.id} className="relative">
          <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#E8F1EC] text-[#176B4D]">
            <CheckCircle2 className="h-3 w-3" />
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.to_status} />
            <span className="text-xs text-[#68766F]">
              {new Date(item.created_at).toLocaleString()}
            </span>
          </div>
          {item.note && (
            <p className="mt-1.5 text-sm text-[#68766F]">{item.note}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
