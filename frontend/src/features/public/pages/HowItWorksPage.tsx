import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, ClipboardCheck, ShieldCheck, Wrench } from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Report',
    desc: 'Citizens submit an issue with a description, category, severity, photographs, and exact map location.',
    Icon: Camera,
  },
  {
    num: '02',
    title: 'Verify',
    desc: 'Administrators review the report, verify validity, set priority, and assign a resolution deadline.',
    Icon: ShieldCheck,
  },
  {
    num: '03',
    title: 'Resolve',
    desc: 'Field workers accept the assignment, update progress on-site, and upload before-and-after evidence.',
    Icon: Wrench,
  },
  {
    num: '04',
    title: 'Track & Review',
    desc: 'Citizens follow the immutable status timeline, rate the resolution, or request a reopen if needed.',
    Icon: ClipboardCheck,
  },
];

export function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <span className="inline-block rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
          Platform Workflow
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#17231E]">How CivicFix Works</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#68766F]">
          A structured, accountable workflow from citizen report to verified resolution.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {STEPS.map((s) => {
          const Icon = s.Icon;
          return (
            <div key={s.num} className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="rounded-lg bg-[#E8F1EC] p-2.5 text-[#176B4D]">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs font-semibold text-[#68766F]">STEP {s.num}</span>
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#17231E]">{s.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#68766F]">{s.desc}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-[#17231E]">Issue Lifecycle States</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            'Submitted',
            'Under Review',
            'Verified',
            'Assigned',
            'In Progress',
            'Resolved',
            'Closed',
            'On Hold',
            'Rejected',
            'Reopened',
          ].map((st) => (
            <span
              key={st}
              className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2.5 py-1 text-xs font-medium text-[#176B4D]"
            >
              <CheckCircle2 className="h-3 w-3" />
              {st}
            </span>
          ))}
        </div>
      </div>

      <Link
        to="/report"
        className="inline-flex items-center rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2E8B68]"
      >
        Start Reporting an Issue
      </Link>
    </div>
  );
}
