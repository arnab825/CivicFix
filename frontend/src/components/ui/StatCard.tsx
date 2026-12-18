import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'green' | 'amber' | 'red' | 'blue';
  active?: boolean;
  onClick?: () => void;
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
  active = false,
  onClick,
}: StatCardProps) {
  const baseClass = `rounded-xl border bg-white px-3.5 py-3 text-left shadow-2xs transition-all ${
    active
      ? 'border-[#176B4D] ring-1 ring-[#176B4D]/25'
      : 'border-[#E5EBE7] hover:border-[#C9D6CE]'
  } ${onClick ? 'cursor-pointer' : ''}`;

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium leading-snug text-[#68766F] sm:text-xs">{title}</span>
        <div className={`shrink-0 rounded-md p-1.5 ${ACCENT_STYLES[accent]}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <span className="text-xl font-semibold tracking-tight text-[#17231E]">{value}</span>
        {subtitle && <span className="truncate text-[11px] text-[#68766F]">{subtitle}</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`w-full ${baseClass}`}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
