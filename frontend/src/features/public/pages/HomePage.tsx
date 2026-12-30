import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  GitBranch,
  ListFilter,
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
    desc: 'Submit a description in English, Bengali, or Hindi with photos and exact GPS coordinates.',
    outcome: 'Tracking Code + Map Pin',
    Icon: Camera,
  },
  {
    step: '02',
    title: 'Review and categorise',
    desc: 'AI-assisted triage and verification confirm the issue category, severity, and SLA target.',
    outcome: 'Verified Priority & SLA',
    Icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'Route to department',
    desc: 'Deterministic ward and category rules route primary and supporting municipal teams.',
    outcome: 'Primary + Supporting Dept',
    Icon: GitBranch,
  },
  {
    step: '04',
    title: 'Track to resolution',
    desc: 'Follow live field updates, inspect before-and-after photos, and confirm completion.',
    outcome: 'Citizen-Verified Fix',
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

const SERVICE_SLIDES = [
  {
    badge: 'Field & Citizen Coordination',
    title: 'Verified On-Site Inspections & Resolution',
    desc: 'Municipal field engineers and residents verify completed street and utility repairs together with before-and-after photographic evidence.',
    routing: 'Primary Lead + Citizen Verification',
    img: CIVIC_IMAGES.communityCitizens,
  },
  {
    badge: 'Electrical & Lighting',
    title: 'Streetlight Outages & Night Safety',
    desc: 'Dark stretches, flickering LED fixtures, and damaged poles are automatically routed to Electrical & Lighting crews by ward.',
    routing: 'Electrical & Lighting · Public Infrastructure',
    img: CIVIC_IMAGES.streetlight,
  },
  {
    badge: 'Water & Drainage',
    title: 'Water Main Leaks & Pipeline Maintenance',
    desc: 'Burst supply pipes, leaking street valves, and water pressure hazards are prioritized with SLA deadlines for rapid containment.',
    routing: 'Water & Drainage · Rapid Response',
    img: CIVIC_IMAGES.waterLeakage,
  },
  {
    badge: 'Multi-Department Coordination',
    title: 'Storm Drainage & Waterlogging Response',
    desc: 'Monsoon waterlogging triggers primary Drainage clearance alongside supporting Public Works & Roads surface restoration.',
    routing: 'Drainage (Primary) + Roads (Supporting)',
    img: CIVIC_IMAGES.drainage,
  },
  {
    badge: 'Parks & Civic Facilities',
    title: 'Walkways, Benches & Public Spaces',
    desc: 'Damaged footpaths, park seating, and neighborhood transit shelters are tracked transparently from report to repair.',
    routing: 'Parks & Civic Facilities',
    img: CIVIC_IMAGES.publicInfrastructure,
  },
];

export function HomePage() {
  const { profile } = useAuthStore();
  const isStaff = Boolean(
    profile && (profile.role === 'administrator' || profile.role === 'field_worker'),
  );
  const [mapStatus, setMapStatus] = useState('');
  const [mapSearch, setMapSearch] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);

  useEffect(() => {
    if (isStaff || slidePaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % SERVICE_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isStaff, slidePaused]);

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
      <section className="border-b border-[#E5EBE7] bg-[#E8F1EC]/50">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-4 lg:px-8">
          {TRUST_PRINCIPLES.map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 text-xs font-medium text-[#17231E] sm:text-sm"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#176B4D] text-white">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. How CivicFix Works (Connected Editorial Stepper) */}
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
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#176B4D] hover:underline"
          >
            View full lifecycle
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="relative mt-10">
          {/* Desktop horizontal connector line behind step nodes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-6 hidden h-0.5 bg-[#E5EBE7] lg:block"
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.Icon;
              return (
                <div
                  key={item.step}
                  className="group relative flex flex-col justify-between rounded-xl border border-[#E5EBE7] bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-[#176B4D]/45 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="relative z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-[#176B4D]/20 bg-[#E8F1EC] text-[#176B4D] transition-colors group-hover:bg-[#176B4D] group-hover:text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="rounded-full border border-[#E5EBE7] bg-[#F8FAF9] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#176B4D]">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-base font-semibold text-[#17231E]">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#68766F]">{item.desc}</p>
                  </div>

                  <div className="mt-5 border-t border-[#E5EBE7] pt-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#176B4D]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {item.outcome}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Explore Civic Issues */}
      <section className="border-y border-[#E5EBE7] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E5EBE7] pb-6 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
                Public Explorer
              </span>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#17231E]">
                Explore Civic Issues
              </h2>
              <p className="mt-1.5 text-sm text-[#68766F]">
                Filter recent public reports and inspect their locations on the interactive map.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#124C3A] sm:text-sm"
              >
                Open Full Issue Explorer
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/map"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-4 py-2 text-xs font-semibold text-[#17231E] transition-colors hover:border-[#176B4D]/40 hover:bg-white sm:text-sm"
              >
                <MapPin className="h-4 w-4 text-[#176B4D]" />
                Full Map
              </Link>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <div className="relative sm:col-span-7">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
                  <input
                    type="text"
                    value={mapSearch}
                    onChange={(e) => setMapSearch(e.target.value)}
                    placeholder="Search keyword or street..."
                    className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-2 pl-9 pr-3 text-sm text-[#17231E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="relative sm:col-span-5">
                  <HomeStatusDropdown value={mapStatus} onChange={setMapStatus} />
                </div>
              </div>

              <div className="space-y-3">
                {issues.slice(0, 3).map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.id}`}
                    className="group block rounded-xl border border-[#E5EBE7] border-l-4 border-l-[#176B4D] bg-[#F8FAF9] p-4 transition-all hover:border-[#176B4D]/40 hover:bg-white hover:shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-medium text-[#176B4D]">
                          {issue.report_code}
                        </span>
                        {issue.category && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#68766F] border border-[#E5EBE7]">
                            {issue.category.name}
                          </span>
                        )}
                      </div>
                      <StatusBadge status={issue.status} />
                    </div>
                    <h3 className="mt-2 line-clamp-1 text-sm font-semibold text-[#17231E] group-hover:text-[#176B4D]">
                      {issue.title}
                    </h3>
                    {issue.address && (
                      <p className="mt-1 flex items-center gap-1 truncate text-xs text-[#68766F]">
                        <MapPin className="h-3 w-3 shrink-0 text-[#176B4D]" />
                        <span className="truncate">{issue.address}</span>
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center justify-between border-t border-[#E5EBE7]/80 pt-2 text-xs text-[#68766F]">
                      <div className="flex items-center gap-2">
                        <PriorityBadge severity={issue.severity} />
                        {issue.department && (
                          <span className="truncate text-[11px] font-medium text-[#17231E]">
                            · {issue.department.name}
                          </span>
                        )}
                      </div>
                      <span>
                        {new Date(issue.created_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-[#F8FAF9] shadow-sm">
                <div className="flex items-center justify-between border-b border-[#E5EBE7] bg-white px-4 py-2.5 text-xs text-[#68766F]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#17231E]">
                    <MapPin className="h-3.5 w-3.5 text-[#176B4D]" />
                    Live Public Issue Map
                  </span>
                  <span>{issues.length} mapped report(s)</span>
                </div>
                <MapPanel issues={issues} height="430px" />
              </div>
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

          {/* Interactive Department & Field Service Slideshow */}
          <div
            className="mt-8 border-t border-[#E5EBE7] pt-8"
            onMouseEnter={() => setSlidePaused(true)}
            onMouseLeave={() => setSlidePaused(false)}
          >
            {(() => {
              const activeSlide = SERVICE_SLIDES[slideIdx];
              return (
                <div className="overflow-hidden rounded-xl border border-[#E5EBE7] bg-[#F8FAF9]">
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#17231E]/5 lg:col-span-7 lg:aspect-auto lg:h-80">
                      <img
                        key={`slide-img-${slideIdx}`}
                        src={activeSlide.img.url}
                        alt={activeSlide.img.alt}
                        className="animate-slide-fade h-full w-full object-cover"
                      />
                      <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#176B4D] shadow-xs">
                        <Building2 className="h-3.5 w-3.5" />
                        <span>{activeSlide.routing}</span>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between p-6 lg:col-span-5">
                      <div key={`slide-text-${slideIdx}`} className="animate-slide-fade">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex rounded-full bg-[#E8F1EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#176B4D]">
                            {activeSlide.badge}
                          </span>
                          <span className="font-mono text-xs text-[#68766F]">
                            0{slideIdx + 1} / 0{SERVICE_SLIDES.length}
                          </span>
                        </div>
                        <h3 className="mt-3 text-xl font-bold tracking-tight text-[#17231E]">
                          {activeSlide.title}
                        </h3>
                        <p className="mt-2.5 text-sm leading-relaxed text-[#68766F]">
                          {activeSlide.desc}
                        </p>
                      </div>

                      <div className="mt-6 space-y-4">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Link
                            to="/departments"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124C3A]"
                          >
                            View Department Services
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            to="/report"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3.5 py-2 text-xs font-semibold text-[#17231E] hover:bg-[#F8FAF9]"
                          >
                            Report Issue
                          </Link>
                        </div>

                        <div className="flex items-center justify-between border-t border-[#E5EBE7] pt-3">
                          <div className="flex items-center gap-1.5">
                            {SERVICE_SLIDES.map((s, idx) => (
                              <button
                                key={s.badge}
                                type="button"
                                aria-label={`Show slide ${idx + 1}: ${s.title}`}
                                onClick={() => setSlideIdx(idx)}
                                className={`h-2 rounded-full transition-all ${
                                  idx === slideIdx
                                    ? 'w-6 bg-[#176B4D]'
                                    : 'w-2 bg-[#E5EBE7] hover:bg-[#176B4D]/40'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Previous service slide"
                              onClick={() =>
                                setSlideIdx(
                                  (prev) => (prev - 1 + SERVICE_SLIDES.length) % SERVICE_SLIDES.length,
                                )
                              }
                              className="rounded-lg border border-[#E5EBE7] bg-white p-1.5 text-[#17231E] hover:bg-[#E8F1EC] hover:text-[#176B4D]"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Next service slide"
                              onClick={() =>
                                setSlideIdx((prev) => (prev + 1) % SERVICE_SLIDES.length)
                              }
                              className="rounded-lg border border-[#E5EBE7] bg-white p-1.5 text-[#17231E] hover:bg-[#E8F1EC] hover:text-[#176B4D]"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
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

const HOME_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses', icon: ListFilter },
  { value: 'submitted', label: 'Submitted', icon: Clock },
  { value: 'verified', label: 'Verified', icon: ShieldCheck },
  { value: 'in_progress', label: 'In Progress', icon: Wrench },
  { value: 'resolved', label: 'Resolved', icon: CheckCircle2 },
] as const;

function HomeStatusDropdown({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const current = HOME_STATUS_OPTIONS.find((o) => o.value === value) ?? HOME_STATUS_OPTIONS[0];
  const CurrentIcon = current.icon;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Filter map by status"
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E] transition-colors hover:border-[#176B4D]/50 focus:border-[#176B4D] focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <CurrentIcon className="h-4 w-4 shrink-0 text-[#176B4D]" aria-hidden="true" />
          <span className="truncate">{current.label}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#68766F] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute right-0 z-30 mt-1.5 w-full min-w-[180px] overflow-hidden rounded-xl border border-[#E5EBE7] bg-white py-1 shadow-lg"
        >
          {HOME_STATUS_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = opt.value === value;
            return (
              <li key={opt.value || 'all'}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                      : 'text-[#17231E] hover:bg-[#F8FAF9]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#176B4D]" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <Check className="h-3.5 w-3.5 text-[#176B4D]" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
