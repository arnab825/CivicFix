import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'green' | 'amber' | 'red' | 'blue';
}

const ACCENT_STYLES = {
  green: 'bg-[#E8F1EC] text-[#176B4D]',
  amber: 'bg-amber-50 text-[#D99A27]',
  red: 'bg-red-50 text-[#D94B4B]',
  blue: 'bg-blue-50 text-[#3977C5]',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'green',
}: StatCardProps) {
  return (
    <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-[#68766F]">{title}</span>
        <div className={`rounded-lg p-2 ${ACCENT_STYLES[accent]}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight text-[#17231E]">
        {value}
      </div>
      {subtitle && <p className="mt-1 text-xs text-[#68766F]">{subtitle}</p>}
    </div>
  );
}
