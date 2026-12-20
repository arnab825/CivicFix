import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  GitBranch,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { api } from '@/lib/api';
import { getDashboardPath, useAuthStore } from '@/store/authStore';
import type { AnalyticsSummary, AnalyticsTrends, Issue } from '@/types';
import { CIVIC_IMAGES } from '@/features/public/assets/images';
import { MapPanel } from '@/components/map/MapPanel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { FaqAccordion } from '@/features/public/components/FaqAccordion';

const TRUST_PRINCIPLES = [
  'Transparent Public Tracking',
  'Ward & GPS Location Mapping',
  'Department Routing & Coordination',
  'Verified Before & After Evidence',
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Report a problem',
    desc: 'Submit a description, photographs, and exact map coordinates.',
    Icon: Camera,
  },
  {
    step: '02',
    title: 'Review and categorise the issue',
    desc: 'AI-assisted triage and verification confirm category and priority.',
    Icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'Route to the responsible department',
    desc: 'Deterministic ward and category rules route primary and supporting teams.',
    Icon: GitBranch,
  },
  {
    step: '04',
    title: 'Track field work and resolution',
    desc: 'Follow live status updates and inspect before-and-after evidence.',
    Icon: ClipboardCheck,
  },
];

const ROUTING_PIPELINE = [
  { label: 'Citizen Report', sub: 'Photo & GPS coordinates' },
  { label: 'AI-Assisted Classification', sub: 'Multilingual category suggestion' },
  { label: 'Department Routing', sub: 'Ward & category rules' },
  { label: 'Field Assignment', sub: 'Primary & supporting crews' },
  { label: 'Resolution', sub: 'Citizen-verified completion' },
];

export function HomePage() {
  const { profile } = useAuthStore();
  const isStaff = Boolean(
    profile && (profile.role === 'administrator' || profile.role === 'field_worker'),
  );
  const [mapStatus, setMapStatus] = useState('');
  const [mapSearch, setMapSearch] = useState('');

  const { data: summary } = useQuery({
    queryKey: ['public-home-summary'],
    queryFn: async () => (await api.get<AnalyticsSummary>('/analytics/summary')).data,
    enabled: !isStaff,
  });

  const { data: trends } = useQuery({
    queryKey: ['public-home-trends'],
    queryFn: async () => (await api.get<AnalyticsTrends>('/analytics/trends')).data,
    enabled: !isStaff,
  });

  const { data: issues = [] } = useQuery({
    queryKey: ['public-home-issues', mapStatus, mapSearch],
    queryFn: async () => {
      const params: Record<string, string> = { limit: '30' };
      if (mapStatus) params.status = mapStatus;
      if (mapSearch) params.search = mapSearch;
      return (await api.get<Issue[]>('/issues', { params })).data;
    },
    enabled: !isStaff,
  });

  if (isStaff && profile) {
    return <Navigate to={getDashboardPath(profile.role)} replace />;
  }

  return (
    <div className="bg-[#F8FAF9] text-[#17231E]">
      {/* 1. Hero Section */}
      <section className="border-b border-[#E5EBE7] bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
          <div className="space-y-6 lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#176B4D]" />
              Citizen-Powered Civic Reporting
            </span>

            <h1 className="text-4xl font-bold tracking-tight text-[#17231E] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Better Streets Start{' '}
              <span className="text-[#176B4D]">With a Voice.</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#68766F] sm:text-lg">
              Snap a photo, pin the exact location, and watch municipal teams verify, dispatch,
              and resolve neighborhood infrastructure issues with full transparency.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#124C3A]"
              >
                Report an Issue
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-white px-5 py-3 text-sm font-semibold text-[#17231E] transition-colors hover:border-[#176B4D]/40 hover:bg-[#F8FAF9]"
              >
                <MapPin className="h-4 w-4 text-[#176B4D]" />
                Explore the Map
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs font-medium text-[#68766F]">
              <span className="inline-flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5 text-[#176B4D]" />
                Photo &amp; GPS Evidence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#176B4D]" />
                AI-Assisted Triage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#176B4D]" />
                Verified Before &amp; After
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] shadow-md">
              <img
                src={CIVIC_IMAGES.heroCity.url}
                alt={CIVIC_IMAGES.heroCity.alt}
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17231E]/40 via-transparent to-transparent" />
              <div className="absolute right-4 top-4 hidden items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#17231E] shadow-xs sm:inline-flex">
                <MapPin className="h-3.5 w-3.5 text-[#176B4D]" />
                GPS &amp; Ward Routing
              </div>
              <div className="absolute bottom-4 left-4 right-4 rounded-lg border border-[#E5EBE7] bg-white/95 p-3.5 shadow-sm sm:right-auto sm:w-80">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#176B4D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>End-to-End Civic Accountability</span>
                </div>
                <p className="mt-1 text-xs text-[#68766F]">
                  Citizen Report → Department Routing → Field Resolution
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Trust & Platform Capabilities */}
      <section className="border-b border-[#E5EBE7] bg-[#F8FAF9]">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4 lg:px-8">
          {TRUST_PRINCIPLES.map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 text-xs font-medium text-[#17231E] sm:text-sm"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#176B4D]" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. How CivicFix Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
              Workflow
            </span>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#17231E]">
              How CivicFix Works
            </h2>
            <p className="mt-2 text-sm text-[#68766F] sm:text-base">
              Four structured steps from citizen report to verified resolution.
            </p>
          </div>
          <Link
            to="/how-it-works"
            className="text-sm font-medium text-[#176B4D] hover:underline"
          >
            View full lifecycle &rarr;
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 divide-y divide-[#E5EBE7] rounded-xl border border-[#E5EBE7] bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.Icon;
            return (
              <div key={item.step} className="p-6">
                <div className="flex items-center justify-between">
                  <div className="rounded-lg bg-[#E8F1EC] p-2 text-[#176B4D]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#68766F]">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#17231E]">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#68766F]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Explore Civic Issues */}
      <section className="border-y border-[#E5EBE7] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
                  Public Explorer
                </span>
                <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#17231E]">
                  Explore Civic Issues
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#68766F]">
                  Filter recent public reports and inspect their locations on the interactive map.
                </p>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
                  <input
                    type="text"
                    value={mapSearch}
                    onChange={(e) => setMapSearch(e.target.value)}
                    placeholder="Filter by keyword or street..."
                    className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-2 pl-9 pr-3 text-sm text-[#17231E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={mapStatus}
                  onChange={(e) => setMapStatus(e.target.value)}
                  aria-label="Filter map by status"
                  className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E]"
                >
                  <option value="">All Statuses</option>
                  <option value="submitted">Submitted</option>
                  <option value="verified">Verified</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              <div className="space-y-3">
                {issues.slice(0, 3).map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.id}`}
                    className="block rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] p-4 transition-colors hover:border-[#176B4D]/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#68766F]">{issue.report_code}</span>
                      <StatusBadge status={issue.status} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#17231E]">{issue.title}</h3>
                    <div className="mt-2 flex items-center justify-between text-xs text-[#68766F]">
                      <PriorityBadge severity={issue.severity} />
                      <span>{new Date(issue.created_at).toLocaleDateString()}</span>
                    </div>
                  </Link>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#124C3A]"
                >
                  Open Full Issue Explorer
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/map"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-white px-4 py-2.5 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                >
                  <MapPin className="h-4 w-4 text-[#176B4D]" />
                  Full Map
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <MapPanel issues={issues} height="480px" />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Department Routing & Coordination */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-6 sm:p-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
                Department Routing &amp; Coordination
              </span>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#17231E] sm:text-3xl">
                Connecting Every Report to the Right Municipal Team
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#68766F]">
                Complaints are matched by category and ward coverage to a primary owning
                department, with supporting departments coordinated for multi-agency issues such as
                drainage and road repairs.
              </p>
            </div>
            <Link
              to="/departments"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#176B4D] bg-[#E8F1EC] px-4 py-2.5 text-sm font-semibold text-[#176B4D] transition-colors hover:bg-[#176B4D] hover:text-white"
            >
              <Building2 className="h-4 w-4" />
              Explore Departments
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {ROUTING_PIPELINE.map((stage, idx) => (
              <div
                key={stage.label}
                className="relative flex flex-col justify-between rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold text-[#176B4D]">
                    0{idx + 1}
                  </span>
                  {idx < ROUTING_PIPELINE.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 text-[#68766F] lg:block" />
                  )}
                </div>
                <div className="mt-3">
                  <h3 className="text-sm font-semibold text-[#17231E]">{stage.label}</h3>
                  <p className="mt-0.5 text-xs text-[#68766F]">{stage.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Community Impact (Verified Live Analytics Only) */}
      <section className="border-y border-[#E5EBE7] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
                Community Impact
              </span>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#17231E] sm:text-3xl">
                Transparent Community Tracking
              </h2>
            </div>
            <Link to="/impact" className="text-sm font-medium text-[#176B4D] hover:underline">
              View full impact &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#176B4D] bg-[#F8FAF9] p-4 sm:p-5">
              <div className="text-xs font-medium text-[#68766F]">Reports Submitted</div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#17231E] sm:text-3xl">
                {summary?.total_issues ?? '—'}
              </div>
              <div className="mt-1 text-[11px] text-[#68766F]">Total logged issues</div>
            </div>
            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#2E8B68] bg-[#F8FAF9] p-4 sm:p-5">
              <div className="text-xs font-medium text-[#68766F]">Issues Resolved</div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#176B4D] sm:text-3xl">
                {summary?.resolved_issues ?? '—'}
              </div>
              <div className="mt-1 text-[11px] text-[#68766F]">Verified completions</div>
            </div>
            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#3977C5] bg-[#F8FAF9] p-4 sm:p-5">
              <div className="text-xs font-medium text-[#68766F]">Active Reports</div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#3977C5] sm:text-3xl">
                {summary ? summary.pending_issues + summary.in_progress_issues : '—'}
              </div>
              <div className="mt-1 text-[11px] text-[#68766F]">In review or progress</div>
            </div>
            <div className="rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#17231E] bg-[#F8FAF9] p-4 sm:p-5">
              <div className="text-xs font-medium text-[#68766F]">Departments</div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#17231E] sm:text-3xl">
                {trends?.by_department.length ?? '—'}
              </div>
              <div className="mt-1 text-[11px] text-[#68766F]">Active departments</div>
            </div>
            <div className="col-span-2 flex items-center justify-between rounded-xl border border-[#E5EBE7] border-t-2 border-t-[#D99A27] bg-[#F8FAF9] p-4 sm:p-5 lg:col-span-1 lg:block">
              <div>
                <div className="text-xs font-medium text-[#68766F]">Avg Resolution</div>
                <div className="mt-0.5 text-[11px] text-[#68766F] lg:hidden">From report to fix</div>
              </div>
              <div className="text-2xl font-bold tabular-nums text-[#17231E] lg:mt-1.5 lg:text-3xl">
                {summary?.avg_resolution_hours ? `${summary.avg_resolution_hours}h` : 'N/A'}
              </div>
              <div className="mt-1 hidden text-[11px] text-[#68766F] lg:block">From report to fix</div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Frequently Asked Questions */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-3xl font-bold tracking-tight text-[#17231E]">
          Frequently Asked Questions
        </h2>
        <p className="mt-2 text-center text-sm text-[#68766F]">
          Clear answers about reporting, verification, tracking, and privacy on CivicFix.
        </p>
        <div className="mt-8">
          <FaqAccordion />
        </div>
      </section>

      {/* 8. Final Report an Issue CTA */}
      <section className="bg-[#176B4D] text-white">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 lg:px-8">
          <Wrench className="mx-auto mb-3 h-7 w-7 text-white/85" />
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Your Neighbourhood Deserves Better.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-white/85">
            Submit a report with photos and GPS coordinates, and follow every step through to
            verified completion.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/report"
              className="rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#176B4D] hover:bg-[#E8F1EC]"
            >
              Report an Issue
            </Link>
            <Link
              to="/departments"
              className="rounded-lg border border-white/35 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              View Departments
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
