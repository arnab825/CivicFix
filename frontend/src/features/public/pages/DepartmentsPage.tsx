import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Droplets,
  Lightbulb,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { api } from '@/lib/api';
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

export function DepartmentsPage() {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [activeOnly, setActiveOnly] = useState(true);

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
          <div className="sm:col-span-4">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by issue category"
              className="w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm text-[#17231E]"
            >
              <option value="">All Issue Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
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
              return (
                <article
                  key={dept.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E5EBE7] bg-white p-6 transition-colors hover:border-[#176B4D]/40"
                >
                  <div>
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
                          {dept.supported_categories.map((cat) => (
                            <Link
                              key={cat.id}
                              to={`/explore?category=${cat.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E5EBE7] bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#17231E] hover:border-[#176B4D] hover:text-[#176B4D]"
                            >
                              <Sparkles className="h-2.5 w-2.5 text-[#176B4D]" />
                              {cat.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 border-t border-[#E5EBE7] pt-3">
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
