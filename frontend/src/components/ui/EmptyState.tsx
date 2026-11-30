import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5EBE7] bg-white px-6 py-12 text-center">
      <div className="rounded-full bg-[#E8F1EC] p-3 text-[#176B4D]">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#17231E]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#68766F]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
