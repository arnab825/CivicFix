import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  HeartHandshake,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Wrench,
  XCircle,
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
  'Transparent Tracking',
  'Location-Based Reporting',
  'Evidence-Based Resolution',
  'Community Participation',
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Report the problem',
    desc: 'Submit a description, photographs, and exact map coordinates.',
    Icon: Camera,
  },
  {
    step: '02',
    title: 'Verify the information',
    desc: 'Administrators review validity, set priority, and assign deadlines.',
    Icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'Assign the responsible team',
    desc: 'Municipal departments and field workers receive clear assignments.',
    Icon: Wrench,
  },
  {
    step: '04',
    title: 'Track the resolution',
    desc: 'Follow status updates and inspect before-and-after evidence.',
    Icon: ClipboardCheck,
  },
];

const CATEGORY_CARDS = [
  {
    title: 'Road & Pothole Issues',
    matchName: 'Road Damage',
    desc: 'Surface cracks, potholes, and damaged paving.',
    image: CIVIC_IMAGES.roadDamage,
    wide: true,
  },
  {
    title: 'Garbage & Waste Management',
    matchName: 'Garbage and Waste',
    desc: 'Overflowing bins, missed pickups, and illegal dumping.',
    image: CIVIC_IMAGES.wasteManagement,
    wide: true,
  },
  {
    title: 'Streetlight Problems',
    matchName: 'Streetlight Problems',
    desc: 'Outages, flickering bulbs, and damaged poles.',
    image: CIVIC_IMAGES.streetlight,
    wide: false,
  },
  {
    title: 'Water Supply & Leakage',
    matchName: 'Water Leakage',
    desc: 'Pipe bursts, street leaks, and valve issues.',
    image: CIVIC_IMAGES.waterLeakage,
    wide: false,
  },
  {
    title: 'Drainage & Sanitation',
    matchName: 'Drainage Problems',
    desc: 'Blocked storm drains and waterlogging.',
    image: CIVIC_IMAGES.drainage,
    wide: false,
  },
  {
    title: 'Public Infrastructure',
    matchName: 'Public Infrastructure',
    desc: 'Benches, sidewalks, and civic facilities.',
    image: CIVIC_IMAGES.publicInfrastructure,
    wide: false,
  },
];

const COMMUNITY_ROLES = [
  {
    title: 'Citizens',
    desc: 'Residents reporting neighborhood problems with clear photos and locations.',
    Icon: Users,
  },
  {
    title: 'Community Volunteers',
    desc: 'Local volunteers supporting awareness and neighborhood cleanups.',
    Icon: HeartHandshake,
  },
  {
    title: 'Field Workers',
    desc: 'Municipal technicians resolving infrastructure issues on the ground.',
    Icon: Wrench,
  },
  {
    title: 'Administrative Teams',
    desc: 'Operations coordinators routing reports to the right departments.',
    Icon: ShieldCheck,
  },
];

export function HomePage() {
  const { profile } = useAuthStore();
  const isStaff = Boolean(
    profile && (profile.role === 'administrator' || profile.role === 'field_worker'),
  );
  const [mapStatus, setMapStatus] = useState('');
  const [mapSearch, setMapSearch] = useState('');
  const [testimonialIdx, setTestimonialIdx] = useState(0);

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

  const { data: reviews = [] } = useQuery({
    queryKey: ['public-home-reviews'],
    queryFn: async () =>
      (
        await api.get<
          {
            id: string;
            rating: number;
            comment: string | null;
            user_name: string;
            user_role: string;
            user_avatar: string | null;
          }[]
        >('/issues/public/reviews')
      ).data,
    enabled: !isStaff,
  });

  if (isStaff && profile) {
    return <Navigate to={getDashboardPath(profile.role)} replace />;
  }

  const getCategoryCount = (matchName: string) => {
    const found = trends?.by_category.find((c) => c.category === matchName);
    return found ? found.count : null;
  };

  return (
    <div className="bg-[#F7F8F5] text-[#17231E]">
      {/* 1. Editorial Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E4EAE5] bg-gradient-to-br from-[#F8FAF9] via-white to-[#E8F1EC]/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#176B4D]/8 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6 lg:col-span-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-[#176B4D]/20 bg-[#E8F1EC] px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
              <span className="h-2 w-2 rounded-full bg-[#176B4D]" />
              Citizen-Powered Civic Reporting
            </span>
            <h1 className="text-4xl font-bold tracking-tight text-[#17231E] sm:text-5xl lg:text-[58px] lg:leading-[1.06]">
              Better Streets Start{' '}
              <span className="text-[#176B4D]">With a Voice.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#66736C] sm:text-lg">
              Snap a photo, pin the exact location, and watch municipal teams verify, dispatch,
              and resolve neighborhood infrastructure issues with full transparency.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-xl bg-[#176B4D] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#124C3A] hover:shadow-md"
              >
                Report an Issue
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/issues"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D8E2DC] bg-white px-6 py-3.5 text-sm font-semibold text-[#17231E] transition-colors hover:border-[#176B4D]/40 hover:bg-[#F7F8F5]"
              >
                <MapPin className="h-4 w-4 text-[#176B4D]" />
                Explore the Map
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-medium text-[#66736C]">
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
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45 }}
            className="relative lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-2xl border border-[#DCE5DF] bg-[#EFF3EF] shadow-xl">
              <img
                src={CIVIC_IMAGES.heroCity.url}
                alt={CIVIC_IMAGES.heroCity.alt}
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17231E]/35 via-transparent to-transparent" />
              <div className="absolute right-4 top-4 hidden items-center gap-1.5 rounded-full border border-white/40 bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#17231E] shadow-sm backdrop-blur-xs sm:inline-flex">
                <MapPin className="h-3.5 w-3.5 text-[#176B4D]" />
                Live GPS &amp; Ward Routing
              </div>
              <div className="absolute bottom-4 left-4 right-4 rounded-xl border border-white/30 bg-white/92 p-3.5 shadow-md backdrop-blur-xs sm:right-auto sm:w-80">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#176B4D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>End-to-End Civic Accountability</span>
                </div>
                <p className="mt-1 text-xs text-[#66736C]">
                  Citizen Report → Department Dispatch → Verified Field Completion
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Trust Strip */}
      <section className="border-b border-[#E4EAE5] bg-[#EFF3EF]">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4 lg:px-8">
          {TRUST_PRINCIPLES.map((item) => (
            <div key={item} className="flex items-center gap-2 text-xs font-medium text-[#17231E] sm:text-sm">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#176B4D]" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Problem & Solution (Before / After) */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-[#176B4D]/20 bg-[#E8F1EC] px-3 py-1 text-xs font-semibold tracking-wide text-[#176B4D]">
            Why CivicFix
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
            Small Problems Become Bigger When Nobody Reports Them.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#66736C]">
            CivicFix replaces fragmented reporting with one transparent, evidence-backed workflow.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#E4EAE5] border-t-4 border-t-slate-300 bg-white p-8 shadow-2xs transition-shadow hover:shadow-sm">
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#66736C]">
              Before CivicFix
            </span>
            <h3 className="mt-3 text-xl font-semibold text-[#17231E]">
              Traditional Complaint Friction
            </h3>
            <ul className="mt-5 space-y-3.5 text-sm text-[#66736C]">
              {[
                'Complaints are difficult to track after submission.',
                'Citizens lack clear progress updates.',
                'Reports often miss photographs or accurate coordinates.',
                'Assignment and resolution evidence may be fragmented.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D94B4B]/70" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[#176B4D]/25 border-t-4 border-t-[#176B4D] bg-gradient-to-br from-[#EAF2ED]/75 via-white to-white p-8 shadow-sm transition-shadow hover:shadow-md">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#176B4D] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
              <Sparkles className="h-3 w-3" />
              With CivicFix
            </span>
            <h3 className="mt-3 text-xl font-semibold text-[#17231E]">
              Structured, Accountable Resolution
            </h3>
            <ul className="mt-5 space-y-3.5 text-sm font-medium text-[#17231E]">
              {[
                'One guided reporting workflow with unique tracking codes.',
                'Location-pinned and photograph-supported submissions.',
                'Clear status history from Submitted to Closed.',
                'Visible department assignments and completion evidence.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#176B4D]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 4. Editorial Issue Categories (Mixed Grid) */}
      <section className="border-y border-[#E4EAE5] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
                Explore Issue Categories
              </h2>
              <p className="mt-2 text-base text-[#66736C]">
                Public infrastructure categories tracked across your community.
              </p>
            </div>
            <Link to="/issues" className="text-sm font-medium text-[#176B4D] hover:underline">
              Explore all issues &rarr;
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-6">
            {CATEGORY_CARDS.map((cat) => {
              const count = getCategoryCount(cat.matchName);
              return (
                <Link
                  key={cat.title}
                  to="/issues"
                  className={`group overflow-hidden rounded-2xl border border-[#E4EAE5] bg-[#F7F8F5] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2E8B68]/50 hover:shadow-md ${
                    cat.wide ? 'lg:col-span-3' : 'lg:col-span-3'
                  }`}
                >
                  <div className="overflow-hidden">
                    <img
                      src={cat.image.url}
                      alt={cat.image.alt}
                      loading="lazy"
                      className="h-48 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#17231E]">{cat.title}</h3>
                      {count !== null && (
                        <span className="rounded-full bg-[#EAF2ED] px-2.5 py-0.5 text-xs font-medium text-[#176B4D]">
                          {count} reports
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm text-[#66736C]">{cat.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Connected 4-Step Process */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
              How CivicFix Works
            </h2>
            <p className="mt-2 text-base text-[#66736C]">
              Four clear steps from citizen report to verified resolution.
            </p>
          </div>
          <Link
            to="/how-it-works"
            className="text-sm font-medium text-[#176B4D] hover:underline"
          >
            View full lifecycle &rarr;
          </Link>
        </div>

        <div className="relative mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.Icon;
            return (
              <div
                key={item.step}
                className="relative rounded-2xl border border-[#E4EAE5] bg-white p-6"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-lg bg-[#EAF2ED] p-2.5 text-[#176B4D]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#66736C]">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-semibold text-[#17231E]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#66736C]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Split Issue Explorer & Map */}
      <section className="border-y border-[#E4EAE5] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <div>
                <h2 className="text-3xl font-bold tracking-tight text-[#17231E]">
                  See What&apos;s Happening Around Your Community.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#66736C]">
                  Filter recent reports and explore their exact locations on the interactive map.
                </p>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#66736C]" />
                  <input
                    type="text"
                    value={mapSearch}
                    onChange={(e) => setMapSearch(e.target.value)}
                    placeholder="Filter by keyword or street..."
                    className="w-full rounded-lg border border-[#E4EAE5] py-2 pl-9 pr-3 text-sm focus:border-[#176B4D] focus:outline-none"
                  />
                </div>
                <select
                  value={mapStatus}
                  onChange={(e) => setMapStatus(e.target.value)}
                  aria-label="Filter map by status"
                  className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-sm text-[#17231E]"
                >
                  <option value="">All Statuses</option>
                  <option value="submitted">⚪ Submitted</option>
                  <option value="verified">🛡️ Verified</option>
                  <option value="in_progress">🔧 In Progress</option>
                  <option value="resolved">✅ Resolved</option>
                </select>
              </div>

              <div className="space-y-3">
                {issues.slice(0, 3).map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.id}`}
                    className="block rounded-xl border border-[#E4EAE5] bg-[#F7F8F5] p-4 transition-colors hover:border-[#2E8B68]/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#66736C]">{issue.report_code}</span>
                      <StatusBadge status={issue.status} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#17231E]">{issue.title}</h3>
                    <div className="mt-2 flex items-center justify-between">
                      <PriorityBadge severity={issue.severity} />
                      <span className="text-xs text-[#66736C]">
                        {new Date(issue.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>

              <Link
                to="/map"
                className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#124C3A]"
              >
                Open Full Issue Map
                <MapPin className="h-4 w-4" />
              </Link>
            </div>

            <div className="lg:col-span-7">
              <MapPanel issues={issues} height="500px" />
            </div>
          </div>
        </div>
      </section>

      {/* 7. Impact Statistics */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
              Platform Impact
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
          <div className="rounded-2xl border border-[#E4EAE5] border-t-2 border-t-[#176B4D] bg-white p-4 shadow-2xs sm:p-6">
            <div className="text-xs font-medium text-[#66736C]">Reports Submitted</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#17231E] sm:mt-2 sm:text-3xl">
              {summary?.total_issues ?? '—'}
            </div>
            <div className="mt-1 text-[11px] text-[#66736C]">Total logged issues</div>
          </div>
          <div className="rounded-2xl border border-[#E4EAE5] border-t-2 border-t-[#2E8B68] bg-white p-4 shadow-2xs sm:p-6">
            <div className="text-xs font-medium text-[#66736C]">Issues Resolved</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#176B4D] sm:mt-2 sm:text-3xl">
              {summary?.resolved_issues ?? '—'}
            </div>
            <div className="mt-1 text-[11px] text-[#66736C]">Verified completions</div>
          </div>
          <div className="rounded-2xl border border-[#E4EAE5] border-t-2 border-t-[#3977C5] bg-white p-4 shadow-2xs sm:p-6">
            <div className="text-xs font-medium text-[#66736C]">Active Reports</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#3977C5] sm:mt-2 sm:text-3xl">
              {summary ? summary.pending_issues + summary.in_progress_issues : '—'}
            </div>
            <div className="mt-1 text-[11px] text-[#66736C]">In review or progress</div>
          </div>
          <div className="rounded-2xl border border-[#E4EAE5] border-t-2 border-t-[#17231E] bg-white p-4 shadow-2xs sm:p-6">
            <div className="text-xs font-medium text-[#66736C]">Departments</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#17231E] sm:mt-2 sm:text-3xl">
              {trends?.by_department.length ?? '—'}
            </div>
            <div className="mt-1 text-[11px] text-[#66736C]">Participating teams</div>
          </div>
          <div className="col-span-2 flex items-center justify-between rounded-2xl border border-[#E4EAE5] border-t-2 border-t-[#D99A27] bg-white p-4 shadow-2xs sm:p-6 lg:col-span-1 lg:block">
            <div>
              <div className="text-xs font-medium text-[#66736C]">Avg Resolution</div>
              <div className="mt-0.5 text-[11px] text-[#66736C] lg:hidden">From report to fix</div>
            </div>
            <div className="text-2xl font-bold tabular-nums text-[#17231E] lg:mt-2 lg:text-3xl">
              {summary?.avg_resolution_hours ? `${summary.avg_resolution_hours}h` : 'N/A'}
            </div>
            <div className="mt-1 hidden text-[11px] text-[#66736C] lg:block">From report to fix</div>
          </div>
        </div>
      </section>

      {/* 8. Human-Centered Community Section */}
      <section id="community" className="border-y border-[#E4EAE5] bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="overflow-hidden rounded-2xl border border-[#E4EAE5] lg:col-span-6">
            <img
              src={CIVIC_IMAGES.communityCitizens.url}
              alt={CIVIC_IMAGES.communityCitizens.alt}
              loading="lazy"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div className="space-y-6 lg:col-span-6">
            <h2 className="text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
              Better Communities Start With People Like You.
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {COMMUNITY_ROLES.map(({ title, desc, Icon }) => (
                <div key={title} className="rounded-xl border border-[#E4EAE5] bg-[#F7F8F5] p-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F1EC] text-[#176B4D]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-[#17231E]">{title}</h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#66736C]">{desc}</p>
                </div>
              ))}
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#124C3A]"
            >
              Be Part of the Change
            </Link>
          </div>
        </div>
      </section>

      {/* 9. Verified Citizen Reviews */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
              Verified Citizen Feedback
            </span>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#17231E]">
              Voices From the Community.
            </h2>
          </div>
          {reviews.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous review"
                onClick={() =>
                  setTestimonialIdx((prev) => (prev === 0 ? reviews.length - 1 : prev - 1))
                }
                className="rounded-lg border border-[#E4EAE5] bg-white p-2 text-[#17231E] hover:bg-[#EFF3EF]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next review"
                onClick={() => setTestimonialIdx((prev) => (prev + 1) % reviews.length)}
                className="rounded-lg border border-[#E4EAE5] bg-white p-2 text-[#17231E] hover:bg-[#EFF3EF]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {reviews.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#E4EAE5] bg-white p-10 text-center">
            <p className="text-sm font-medium text-[#17231E]">No citizen reviews submitted yet.</p>
            <p className="mt-1 text-xs text-[#66736C]">
              {profile ? (
                <>
                  Rate a resolved issue from your{' '}
                  <Link
                    to={getDashboardPath(profile.role)}
                    className="font-medium text-[#176B4D] hover:underline"
                  >
                    Dashboard
                  </Link>{' '}
                  to share your experience.
                </>
              ) : (
                <>
                  <Link to="/login" className="font-medium text-[#176B4D] hover:underline">
                    Sign in
                  </Link>{' '}
                  and rate a resolved issue from your Citizen Dashboard to share your experience.
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {reviews.slice(0, 3).map((r, idx) => (
              <div
                key={r.id}
                className={`rounded-2xl border p-6 transition-all ${
                  idx === testimonialIdx
                    ? 'border-[#176B4D]/40 bg-white shadow-sm'
                    : 'border-[#E4EAE5] bg-white'
                }`}
              >
                <div className="flex gap-1 text-[#D99A27]" aria-label={`${r.rating} out of 5 stars`}>
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[#17231E]">
                  &ldquo;{r.comment || 'Issue resolved satisfactorily.'}&rdquo;
                </p>
                <div className="mt-4 flex items-center gap-3 border-t border-[#E4EAE5] pt-3">
                  {r.user_avatar ? (
                    <img
                      src={r.user_avatar}
                      alt={r.user_name}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF2ED] text-xs font-semibold text-[#176B4D]">
                      {r.user_name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-semibold text-[#17231E]">{r.user_name}</div>
                    <div className="text-xs text-[#66736C]">{r.user_role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 10. FAQ */}
      <section className="border-t border-[#E4EAE5] bg-white">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-bold tracking-tight text-[#17231E]">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-center text-sm text-[#66736C]">
            Clear answers about reporting, verification, tracking, and privacy on CivicFix.
          </p>
          <div className="mt-8">
            <FaqAccordion />
          </div>
        </div>
      </section>

      {/* 11. Deep Forest Final CTA */}
      <section className="relative overflow-hidden bg-[#124C3A] text-white">
        <img
          src={CIVIC_IMAGES.ctaNeighborhood.url}
          alt={CIVIC_IMAGES.ctaNeighborhood.alt}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-15"
        />
        <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Your Neighbourhood Deserves Better.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-white/85">
            Start by reporting one problem. Make a difference in your community.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/report"
              className="rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#124C3A] hover:bg-[#EAF2ED]"
            >
              Report an Issue
            </Link>
            <Link
              to="/issues"
              className="rounded-lg border border-white/35 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Explore CivicFix
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
