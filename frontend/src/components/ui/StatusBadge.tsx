import {
  CheckCircle2,
  Clock,
  Eye,
  PauseCircle,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { IssueStatus } from '@/types';

const STATUS_CONFIG: Record<
  IssueStatus,
  { label: string; className: string; Icon: typeof Clock }
> = {
  submitted: {
    label: 'Submitted',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: Clock,
  },
  under_review: {
    label: 'Under Review',
    className: 'bg-blue-50 text-[#3977C5] border-blue-200',
    Icon: Eye,
  },
  verified: {
    label: 'Verified',
    className: 'bg-[#E8F1EC] text-[#176B4D] border-[#2E8B68]/30',
    Icon: ShieldCheck,
  },
  assigned: {
    label: 'Assigned',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Icon: UserCheck,
  },
  in_progress: {
    label: 'In Progress',
    className: 'bg-amber-50 text-[#D99A27] border-amber-200',
    Icon: Wrench,
  },
  resolved: {
    label: 'Resolved',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  closed: {
    label: 'Closed',
    className: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    Icon: CheckCircle2,
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-red-50 text-[#D94B4B] border-red-200',
    Icon: XCircle,
  },
  on_hold: {
    label: 'On Hold',
    className: 'bg-orange-50 text-orange-700 border-orange-200',
    Icon: PauseCircle,
  },
  reopened: {
    label: 'Reopened',
    className: 'bg-purple-50 text-purple-700 border-purple-200',
    Icon: RotateCcw,
  },
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.submitted;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
