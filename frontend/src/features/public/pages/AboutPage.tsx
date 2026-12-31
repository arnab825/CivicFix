import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  Lock,
  ShieldCheck,
  Target,
  User,
  Wrench,
} from 'lucide-react';
import { CIVIC_IMAGES } from '@/features/public/assets/images';

const PRINCIPLES = [
  {
    title: 'Transparency by Default',
    desc: 'Every reported issue receives a unique tracking code and an immutable status timeline from submission to resolution.',
    Icon: Eye,
  },
  {
    title: 'Accountable Workflows',
    desc: 'Validated state transitions ensure reports are verified, assigned to the right department, and backed by completion evidence.',
    Icon: ShieldCheck,
  },
  {
    title: 'Privacy-First Public Maps',
    desc: 'Public issue maps display infrastructure locations and status without exposing private citizen account details.',
    Icon: Lock,
  },
];

const ROLES = [
  {
    title: 'Citizens',
    desc: 'Report local infrastructure problems with photos and map coordinates, track progress, comment, and rate completed resolutions.',
    Icon: User,
  },
  {
    title: 'Municipal Administrators',
    desc: 'Verify incoming reports, set priority and SLA deadlines, assign departments and field workers, and monitor analytics.',
    Icon: ShieldCheck,
  },
  {
    title: 'Field Workers',
    desc: 'Receive clear work assignments with exact locations, update progress on-site, and upload before-and-after repair evidence.',
    Icon: Wrench,
  },
];

export function AboutPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-14 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="max-w-3xl space-y-3">
        <span className="inline-block rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-medium text-[#176B4D]">
          About CivicFix
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
          Turning Public Reports Into Visible, Accountable Action.
        </h1>
        <p className="text-base leading-relaxed text-[#68766F]">
          CivicFix is a civic technology platform designed to make public infrastructure reporting
          transparent, structured, and accountable for communities and municipal teams alike.
        </p>
      </div>

      {/* Feature Image */}
      <div className="overflow-hidden rounded-2xl border border-[#E5EBE7] bg-white shadow-2xs">
        <img
          src={CIVIC_IMAGES.aboutCommunity.url}
          alt={CIVIC_IMAGES.aboutCommunity.alt}
          className="h-72 w-full object-cover sm:h-96"
        />
      </div>

      {/* Mission & Vision */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E5EBE7] border-t-2 border-t-[#176B4D] bg-white p-7 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F1EC] text-[#176B4D]">
              <Target className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold text-[#17231E]">Our Mission</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#68766F]">
            To make public issue reporting more accessible, transparent and accountable by
            connecting citizens, administrators and field workers through one digital platform.
          </p>
          <ul className="mt-4 space-y-1.5 text-xs text-[#68766F]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" aria-hidden="true" />
              <span>Multilingual reporting in English, Bengali, and Hindi</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" aria-hidden="true" />
              <span>Photo, GPS, and live status visibility from report to fix</span>
            </li>
          </ul>
        </div>
        <div className="rounded-2xl border border-[#E5EBE7] border-t-2 border-t-[#2E8B68] bg-white p-7 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F1EC] text-[#176B4D]">
              <Eye className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold text-[#17231E]">Our Vision</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#68766F]">
            To support cleaner, safer and better-maintained communities through citizen
            participation and efficient issue resolution.
          </p>
          <ul className="mt-4 space-y-1.5 text-xs text-[#68766F]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" aria-hidden="true" />
              <span>Faster, accountable routing across municipal departments</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" aria-hidden="true" />
              <span>Verified before-and-after proof for every resolved issue</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Core Principles */}
      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-[#17231E]">Core Principles</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {PRINCIPLES.map((p) => {
            const Icon = p.Icon;
            return (
              <div
                key={p.title}
                className="group rounded-xl border border-[#E5EBE7] bg-white p-6 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/40 hover:shadow-md"
              >
                <div className="inline-flex rounded-lg bg-[#E8F1EC] p-2.5 text-[#176B4D]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#17231E]">{p.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#68766F]">{p.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Who Uses CivicFix */}
      <div className="space-y-6 rounded-2xl border border-[#E5EBE7] bg-white p-8 shadow-2xs">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#17231E]">
            Built for Every Role in the Resolution Lifecycle
          </h2>
          <p className="mt-1.5 text-sm text-[#68766F]">
            Each participant has a focused workspace tailored to their responsibilities.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {ROLES.map((r) => {
            const Icon = r.Icon;
            return (
              <div key={r.title} className="rounded-xl bg-[#F8FAF9] p-5">
                <div className="flex items-center gap-2.5 text-[#176B4D]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[#17231E]">{r.title}</h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#68766F]">{r.desc}</p>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5EBE7] pt-5 text-xs text-[#68766F]">
          <span className="font-medium text-[#17231E]">Issue Lifecycle:</span>
          {['Submitted', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Closed'].map(
            (step) => (
              <span
                key={step}
                className="inline-flex items-center gap-1 rounded-md bg-[#E8F1EC] px-2 py-0.5 font-medium text-[#176B4D]"
              >
                <CheckCircle2 className="h-3 w-3" />
                {step}
              </span>
            )
          )}
        </div>
      </div>

      {/* CTA */}
      <div className="flex flex-wrap gap-3">
        <Link
          to="/report"
          className="rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#2E8B68]"
        >
          Report an Issue
        </Link>
        <Link
          to="/explore"
          className="rounded-lg border border-[#E5EBE7] bg-white px-5 py-2.5 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
        >
          Explore Public Issues
        </Link>
      </div>
    </div>
  );
}
