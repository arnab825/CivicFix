import { AlertOctagon, AlertTriangle, ArrowDown, Minus } from 'lucide-react';
import type { IssueSeverity } from '@/types';

const SEVERITY_CONFIG: Record<
  IssueSeverity,
  { label: string; className: string; Icon: typeof Minus }
> = {
  low: {
    label: 'Low',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: ArrowDown,
  },
  medium: {
    label: 'Medium',
    className: 'bg-blue-50 text-[#3977C5] border-blue-200',
    Icon: Minus,
  },
  high: {
    label: 'High',
    className: 'bg-amber-50 text-[#D99A27] border-amber-200',
    Icon: AlertTriangle,
  },
  critical: {
    label: 'Critical',
    className: 'bg-red-50 text-[#D94B4B] border-red-200',
    Icon: AlertOctagon,
  },
};

export function PriorityBadge({ severity }: { severity: IssueSeverity }) {
  const cfg = SEVERITY_CONFIG[severity] ?? SEVERITY_CONFIG.medium;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
