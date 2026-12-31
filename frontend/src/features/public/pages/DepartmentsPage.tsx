import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Construction,
  Droplets,
  HelpCircle,
  Lightbulb,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Waves,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import { CIVIC_IMAGES, type CivicImageAsset } from '@/features/public/assets/images';
import type { IssueCategory } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface PublicDepartmentItem {
  id: string;
  name: string;
  description: string | null;
  responsibilities: string[];
  supported_categories: { id: string; name: string; slug: string }[];
  ward_coverage: string[];
  coverage_notes: string | null;
  is_active: boolean;
}

function getDeptIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes('light') || n.includes('electric')) return Lightbulb;
  if (n.includes('water') || n.includes('drain') || n.includes('sewer')) return Droplets;
  if (n.includes('sanit') || n.includes('waste') || n.includes('garbage')) return Trash2;
  if (n.includes('road') || n.includes('works') || n.includes('infra')) return Wrench;
  return Building2;
}

function getDeptServiceImage(name: string): CivicImageAsset {
  const n = name.toLowerCase();
  if (n.includes('light') || n.includes('electric')) return CIVIC_IMAGES.streetlight;
  if (n.includes('drain') || n.includes('sewer') || n.includes('storm')) return CIVIC_IMAGES.drainage;
  if (n.includes('water') || n.includes('supply')) return CIVIC_IMAGES.waterLeakage;
  if (n.includes('sanit') || n.includes('waste') || n.includes('garbage')) return CIVIC_IMAGES.wasteManagement;
  if (n.includes('road') || n.includes('works') || n.includes('highway')) return CIVIC_IMAGES.roadDamage;
  return CIVIC_IMAGES.publicInfrastructure;
}

function getCategoryIcon(slugOrName: string): LucideIcon {
  const s = slugOrName.toLowerCase();
  if (s.includes('road') || s.includes('pothole') || s.includes('construction')) return Construction;
  if (s.includes('garbage') || s.includes('waste') || s.includes('trash')) return Trash2;
  if (s.includes('light') || s.includes('bulb')) return Lightbulb;
  if (s.includes('water') || s.includes('leak')) return Droplets;
  if (s.includes('drain') || s.includes('flood')) return Waves;
  if (s.includes('public') || s.includes('infra') || s.includes('building')) return Building2;
  if (s.includes('sanit')) return Sparkles;
  if (s.includes('other')) return HelpCircle;
  return Tag;
}

function CategoryGlyph({ slugOrName, className }: { slugOrName: string; className?: string }) {
  const Icon = getCategoryIcon(slugOrName);
  return <Icon className={className} />;
}

export function DepartmentsPage() {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [activeOnly, setActiveOnly] = useState(true);
  const categoryMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(e.target as Node)) {
        setCategoryMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['public-departments'],
    queryFn: async () => (await api.get<PublicDepartmentItem[]>('/departments/public')).data,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<IssueCategory[]>('/categories')).data,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((dept) => {
      if (activeOnly && !dept.is_active) return false;
      if (categoryFilter && !dept.supported_categories.some((c) => c.id === categoryFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        dept.name.toLowerCase().includes(q) ||
        (dept.description || '').toLowerCase().includes(q) ||
        dept.responsibilities.some((r) => r.toLowerCase().includes(q)) ||
        dept.supported_categories.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [departments, search, categoryFilter, activeOnly]);

  return (
    <div className="bg-[#F8FAF9] py-12 text-[#17231E]">
      <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5EBE7] pb-6 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EBE7] bg-[#E8F1EC] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#176B4D]">
              <Building2 className="h-3.5 w-3.5" />
              Municipal Directory
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#17231E] sm:text-4xl">
              Departments &amp; Services
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#68766F] sm:text-base">
              Explore active municipal departments, their core responsibilities, supported issue
              categories, and configured service coverage areas.
            </p>
          </div>
          <Link
            to="/report"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#176B4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#124C3A]"
          >
            Report an Issue
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5EBE7] bg-white p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#68766F]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search departments, responsibilities, or services..."
              className="w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] py-2 pl-9 pr-3 text-sm text-[#17231E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="relative sm:col-span-4" ref={categoryMenuRef}>
            {(() => {
              const selectedCat = categories.find((c) => c.id === categoryFilter);
              return (
                <>
                  <button
                    type="button"
                    aria-label="Filter by issue category"
                    aria-expanded={categoryMenuOpen}
                    onClick={() => setCategoryMenuOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E] transition-colors hover:border-[#176B4D]/50 focus:border-[#176B4D] focus:outline-none"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <CategoryGlyph
                        slugOrName={selectedCat ? selectedCat.slug || selectedCat.name : ''}
                        className="h-4 w-4 shrink-0 text-[#176B4D]"
                      />
                      <span className="truncate">
                        {selectedCat ? selectedCat.name : 'All Issue Categories'}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#68766F] transition-transform ${
                        categoryMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {categoryMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Issue categories"
                      className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#E5EBE7] bg-white py-1 shadow-lg"
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={categoryFilter === ''}
                        onClick={() => {
                          setCategoryFilter('');
                          setCategoryMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors ${
                          categoryFilter === ''
                            ? 'bg-[#E8F1EC] font-semibold text-[#176B4D]'
                            : 'text-[#17231E] hover:bg-[#F8FAF9]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Tag className="h-4 w-4 shrink-0 text-[#176B4D]" />
                          <span>All Issue Categories</span>
                        </span>
                        {categoryFilter === '' && <Check className="h-4 w-4 text-[#176B4D]" />}
                      </button>
                      {categories.map((c) => {
                        const CatIcon = getCategoryIcon(c.slug || c.name);
                        const isSelected = categoryFilter === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setCategoryFilter(c.id);
                              setCategoryMenuOpen(false);
                            }}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors ${
                              isSelected
                                ? 'bg-[#E8F1EC] font-semibold text-[#176B4D]'
                                : 'text-[#17231E] hover:bg-[#F8FAF9]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <CatIcon className="h-4 w-4 shrink-0 text-[#176B4D]" />
                              <span>{c.name}</span>
                            </span>
                            {isSelected && <Check className="h-4 w-4 text-[#176B4D]" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#17231E] sm:col-span-2 sm:justify-end">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
              className="h-4 w-4 rounded border-[#E5EBE7] text-[#176B4D] focus:ring-[#176B4D]"
            />
            Active only
          </label>
        </div>

        {/* Directory Grid */}
        {isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No matching departments found"
            description="Try clearing your search or selecting a different issue category."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((dept) => {
              const Icon = getDeptIcon(dept.name);
              const serviceImg = getDeptServiceImage(dept.name);
              return (
                <article
                  key={dept.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E5EBE7] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#176B4D]/40 hover:shadow-md"
                >
                  <div>
                    <div className="h-40 w-full overflow-hidden border-b border-[#E5EBE7] bg-[#F8FAF9]">
                      <img
                        src={serviceImg.url}
                        alt={`${dept.name} — ${serviceImg.alt}`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-6 pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F1EC] text-[#176B4D]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h2 className="text-base font-semibold text-[#17231E]">{dept.name}</h2>
                          <span
                            className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${
                              dept.is_active ? 'text-[#176B4D]' : 'text-[#68766F]'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {dept.is_active ? 'Active Service' : 'Currently Inactive'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {dept.description && (
                      <p className="mt-3 text-sm leading-relaxed text-[#68766F]">
                        {dept.description}
                      </p>
                    )}

                    {dept.responsibilities.length > 0 && (
                      <div className="mt-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
                          Responsibilities
                        </p>
                        <ul className="mt-1.5 space-y-1 text-xs text-[#17231E]">
                          {dept.responsibilities.slice(0, 3).map((item) => (
                            <li key={item} className="flex items-start gap-1.5">
                              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {dept.supported_categories.length > 0 && (
                      <div className="mt-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#68766F]">
                          Supported Issue Categories
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {dept.supported_categories.map((cat) => {
                            const CatIcon = getCategoryIcon(cat.slug || cat.name);
                            return (
                              <Link
                                key={cat.id}
                                to={`/explore?category=${cat.id}`}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#17231E] hover:border-[#176B4D] hover:text-[#176B4D]"
                              >
                                <CatIcon className="h-3 w-3 text-[#176B4D]" />
                                {cat.name}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    </div>
                  </div>

                  <div className="mt-5 border-t border-[#E5EBE7] px-6 py-3">
                    <div className="flex items-start gap-1.5 text-xs text-[#68766F]">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
                      <span>
                        <strong className="font-medium text-[#17231E]">Coverage:</strong>{' '}
                        {dept.ward_coverage.join(', ')}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
