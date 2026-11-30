import { FaqAccordion } from '@/features/public/components/FaqAccordion';

export function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-[#17231E]">
        Frequently Asked Questions
      </h1>
      <p className="mt-2 text-sm text-[#68766F]">
        Answers to common questions about reporting, tracking, and resolving public issues.
      </p>
      <div className="mt-8">
        <FaqAccordion />
      </div>
    </div>
  );
}
