import { Link } from 'react-router-dom';
import { ArrowRight, Camera, CheckCircle2, ClipboardCheck, ShieldCheck, Users, Wrench } from 'lucide-react';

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
            <div
              key={s.num}
              className="group rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/40 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <div className="rounded-lg bg-[#E8F1EC] p-2.5 text-[#176B4D] transition-transform duration-200 group-hover:scale-105">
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
        <h2 className="text-base font-semibold text-[#17231E]">How People Work Together</h2>
        <p className="mt-1 text-xs text-[#68766F]">
          A simple journey from the moment you spot a problem to when your street is fixed.
        </p>

        <div className="mt-6 flex flex-col items-stretch gap-3 md:flex-row md:items-center">
          <div className="group flex flex-1 flex-col items-center rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/40 hover:bg-white hover:shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#176B4D] text-white transition-transform duration-200 group-hover:scale-105">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-2.5 text-sm font-semibold text-[#17231E]">You (Citizen)</div>
            <p className="mt-1 text-xs text-[#68766F]">Snap a photo &amp; pin the location</p>
          </div>

          <ArrowRight className="hidden h-5 w-5 shrink-0 text-[#176B4D] md:block" aria-hidden="true" />

          <div className="group flex flex-1 flex-col items-center rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/40 hover:bg-white hover:shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F1EC] text-[#176B4D] transition-transform duration-200 group-hover:scale-105">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-2.5 text-sm font-semibold text-[#17231E]">City Desk</div>
            <p className="mt-1 text-xs text-[#68766F]">Verifies &amp; sends to the right team</p>
          </div>

          <ArrowRight className="hidden h-5 w-5 shrink-0 text-[#176B4D] md:block" aria-hidden="true" />

          <div className="group flex flex-1 flex-col items-center rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/40 hover:bg-white hover:shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F1EC] text-[#176B4D] transition-transform duration-200 group-hover:scale-105">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-2.5 text-sm font-semibold text-[#17231E]">Field Crew</div>
            <p className="mt-1 text-xs text-[#68766F]">Repairs the issue &amp; uploads proof</p>
          </div>

          <ArrowRight className="hidden h-5 w-5 shrink-0 text-[#176B4D] md:block" aria-hidden="true" />

          <div className="group flex flex-1 flex-col items-center rounded-xl border border-[#176B4D]/30 bg-[#E8F1EC]/50 p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/60 hover:bg-[#E8F1EC] hover:shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#176B4D] text-white transition-transform duration-200 group-hover:scale-105">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-2.5 text-sm font-semibold text-[#17231E]">Fixed!</div>
            <p className="mt-1 text-xs text-[#68766F]">You see the result &amp; rate it</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E5EBE7] bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-[#17231E]">Issue Lifecycle</h2>
        <p className="mt-1 text-xs text-[#68766F]">
          How every report moves from submission to completion, plus exception states.
        </p>

        {/* Main Path */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {[
            'Submitted',
            'Under Review',
            'Verified',
            'Assigned',
            'In Progress',
            'Resolved',
            'Closed',
          ].map((st, idx, arr) => (
            <div key={st} className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#176B4D]/25 bg-[#E8F1EC] px-3 py-1.5 text-xs font-semibold text-[#176B4D] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#176B4D] hover:text-white">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {st}
              </span>
              {idx < arr.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#68766F]" aria-hidden="true" />
              )}
            </div>
          ))}
        </div>

        {/* Exception Branches */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5EBE7] pt-3.5 text-xs">
          <span className="font-medium text-[#68766F]">Other states:</span>
          <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-medium text-[#D99A27]">
            On Hold (Paused)
          </span>
          <span className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-[#D94B4B]">
            Rejected (Invalid / Duplicate)
          </span>
          <span className="rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1 font-medium text-purple-700">
            Reopened (Needs Re-work)
          </span>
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
