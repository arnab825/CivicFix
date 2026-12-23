import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Construction,
  Droplets,
  GitBranch,
  HelpCircle,
  Lightbulb,
  Plus,
  ShieldAlert,
  Sparkles,
  Tag,
  TrafficCone,
  Trash2,
  Trees,
  Waves,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Department, IssueCategory } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

const CATEGORY_ICON_OPTIONS: { value: string; label: string; icon: LucideIcon }[] = [
  { value: 'construction', label: 'Road / Construction', icon: Construction },
  { value: 'droplets', label: 'Water / Leak', icon: Droplets },
  { value: 'waves', label: 'Drainage / Flood', icon: Waves },
  { value: 'trash-2', label: 'Garbage / Waste', icon: Trash2 },
  { value: 'lightbulb', label: 'Streetlight / Power', icon: Lightbulb },
  { value: 'building-2', label: 'Public Building', icon: Building2 },
  { value: 'sparkles', label: 'Sanitation / Cleaning', icon: Sparkles },
  { value: 'traffic-cone', label: 'Traffic / Signals', icon: TrafficCone },
  { value: 'trees', label: 'Parks / Trees', icon: Trees },
  { value: 'shield-alert', label: 'Safety / Hazard', icon: ShieldAlert },
  { value: 'wrench', label: 'General Repair', icon: Wrench },
  { value: 'help-circle', label: 'Other', icon: HelpCircle },
  { value: 'tag', label: 'Custom Tag', icon: Tag },
];

const ICON_BY_KEY: Record<string, LucideIcon> = Object.fromEntries(
  CATEGORY_ICON_OPTIONS.map((opt) => [opt.value, opt.icon]),
);

function getDepartmentIcon(name: string): LucideIcon {
  const lower = name.toLowerCase();
  if (lower.includes('light') || lower.includes('electr')) return Lightbulb;
  if (lower.includes('water') || lower.includes('drain')) return Droplets;
  if (lower.includes('sanit') || lower.includes('waste') || lower.includes('garb')) return Trash2;
  if (lower.includes('road') || lower.includes('public works')) return Construction;
  if (lower.includes('park') || lower.includes('tree')) return Trees;
  if (lower.includes('traffic') || lower.includes('signal')) return TrafficCone;
  return Building2;
}

export function AdminDepartmentsPage() {
  const location = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (location.pathname === '/admin/routing') {
      document.getElementById('routing-rules')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.pathname]);
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptEmail, setDeptEmail] = useState('');
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('construction');
  const [ruleCategoryId, setRuleCategoryId] = useState('');
  const [ruleWardId, setRuleWardId] = useState('');
  const [rulePrimaryDeptId, setRulePrimaryDeptId] = useState('');
  const [ruleSupportingDeptId, setRuleSupportingDeptId] = useState('');
  const [rulePriority, setRulePriority] = useState(10);

  const { data: departments = [], isLoading: loadingDepts } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get<Department[]>('/departments')).data,
  });

  const { data: categories = [], isLoading: loadingCats } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<IssueCategory[]>('/categories')).data,
  });

  const createDeptMutation = useMutation({
    mutationFn: async () =>
      api.post('/departments', {
        name: deptName.trim(),
        description: deptDesc.trim() || null,
        contact_email: deptEmail.trim() || null,
      }),
    onSuccess: () => {
      toast.success('Department created.');
      setDeptName('');
      setDeptDesc('');
      setDeptEmail('');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: () => toast.error('Failed to create department.'),
  });

  const toggleDeptMutation = useMutation({
    mutationFn: async (d: Department) =>
      api.patch(`/departments/${d.id}`, { is_active: !d.is_active }),
    onSuccess: () => {
      toast.success('Department updated.');
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
  });

  const createCatMutation = useMutation({
    mutationFn: async () => {
      const slug = catName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      return api.post('/categories', {
        name: catName.trim(),
        slug,
        icon: catIcon || 'tag',
      });
    },
    onSuccess: () => {
      toast.success('Category created.');
      setCatName('');
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: () => toast.error('Failed to create category (name/slug may already exist).'),
  });

  if (loadingDepts || loadingCats) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
          Departments &amp; Categories
        </h1>
        <p className="mt-1 text-sm text-[#68766F]">
          Configure municipal departments and issue categories used for triage and dispatch.
        </p>
      </div>

      {/* Departments Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!deptName.trim()) return;
            createDeptMutation.mutate();
          }}
          className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
            <Building2 className="h-4 w-4 text-[#176B4D]" />
            <span>Add Department</span>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#68766F]">Department Name</label>
            <input
              type="text"
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g. Traffic & Signals"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#68766F]">Contact Email</label>
            <input
              type="email"
              value={deptEmail}
              onChange={(e) => setDeptEmail(e.target.value)}
              placeholder="traffic@civicfix.gov.in"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#68766F]">Description</label>
            <input
              type="text"
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              placeholder="Traffic lights, signage & markings"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm focus:border-[#176B4D] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={createDeptMutation.isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Department
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-[#E5EBE7] bg-white shadow-2xs lg:col-span-2">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] text-xs font-medium uppercase text-[#68766F]">
              <tr>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {departments.map((d) => {
                const DeptIcon = getDepartmentIcon(d.name);
                return (
                  <tr key={d.id} className="hover:bg-[#F8FAF9]">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F1EC] text-[#176B4D]">
                          <DeptIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-medium text-[#17231E]">{d.name}</div>
                          {d.description && (
                            <div className="text-xs text-[#68766F]">{d.description}</div>
                          )}
                        </div>
                      </div>
                    </td>
                  <td className="px-4 py-3 text-xs text-[#68766F]">{d.contact_email ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        d.is_active
                          ? 'bg-[#E8F1EC] text-[#176B4D]'
                          : 'bg-slate-100 text-[#68766F]'
                      }`}
                    >
                      {d.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleDeptMutation.mutate(d)}
                      className="rounded-md border border-[#E5EBE7] px-2.5 py-1 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      {d.is_active ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Categories Section */}
      <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
            <Tag className="h-4 w-4 text-[#176B4D]" />
            <span>Issue Categories ({categories.length})</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              createCatMutation.mutate();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <select
              aria-label="Category symbol"
              value={catIcon}
              onChange={(e) => setCatIcon(e.target.value)}
              className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] focus:border-[#176B4D] focus:outline-none"
            >
              {CATEGORY_ICON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="New category name..."
              className="rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-sm focus:border-[#176B4D] focus:outline-none"
            />
            <button
              type="submit"
              disabled={createCatMutation.isPending}
              className="inline-flex items-center gap-1 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const CatIcon = ICON_BY_KEY[c.icon ?? 'tag'] ?? Tag;
            return (
              <span
                key={c.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-1.5 text-xs font-medium text-[#17231E]"
              >
                <CatIcon className="h-3.5 w-3.5 text-[#176B4D]" />
                <span>{c.name}</span>
                <span className="font-mono text-[10px] text-[#68766F]">({c.slug})</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Deterministic Department Routing Rules */}
      <div id="routing-rules">
        <RoutingRulesSection
          departments={departments}
          categories={categories}
          ruleCategoryId={ruleCategoryId}
          setRuleCategoryId={setRuleCategoryId}
          ruleWardId={ruleWardId}
          setRuleWardId={setRuleWardId}
          rulePrimaryDeptId={rulePrimaryDeptId}
          setRulePrimaryDeptId={setRulePrimaryDeptId}
          ruleSupportingDeptId={ruleSupportingDeptId}
          setRuleSupportingDeptId={setRuleSupportingDeptId}
          rulePriority={rulePriority}
          setRulePriority={setRulePriority}
        />
      </div>
    </div>
  );
}

interface RoutingRuleItem {
  id: string;
  category_name: string;
  ward_name: string;
  primary_department_name: string;
  supporting_department_names: string[];
  priority: number;
  is_active: boolean;
}

function RoutingRulesSection({
  departments,
  categories,
  ruleCategoryId,
  setRuleCategoryId,
  ruleWardId,
  setRuleWardId,
  rulePrimaryDeptId,
  setRulePrimaryDeptId,
  ruleSupportingDeptId,
  setRuleSupportingDeptId,
  rulePriority,
  setRulePriority,
}: {
  departments: Department[];
  categories: IssueCategory[];
  ruleCategoryId: string;
  setRuleCategoryId: (v: string) => void;
  ruleWardId: string;
  setRuleWardId: (v: string) => void;
  rulePrimaryDeptId: string;
  setRulePrimaryDeptId: (v: string) => void;
  ruleSupportingDeptId: string;
  setRuleSupportingDeptId: (v: string) => void;
  rulePriority: number;
  setRulePriority: (v: number) => void;
}) {
  const queryClient = useQueryClient();

  const { data: rules = [] } = useQuery({
    queryKey: ['routing-rules'],
    queryFn: async () => (await api.get<RoutingRuleItem[]>('/government/routing-rules')).data,
  });

  const { data: wards = [] } = useQuery({
    queryKey: ['wards'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/government/wards')).data,
  });

  const createRuleMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/government/routing-rules', {
          category_id: ruleCategoryId,
          ward_id: ruleWardId || null,
          primary_department_id: rulePrimaryDeptId,
          supporting_department_ids: ruleSupportingDeptId ? [ruleSupportingDeptId] : [],
          priority: rulePriority,
          is_active: true,
        })
      ).data,
    onSuccess: () => {
      toast.success('Routing rule added.');
      setRuleSupportingDeptId('');
      void queryClient.invalidateQueries({ queryKey: ['routing-rules'] });
    },
    onError: () => toast.error('Unable to create routing rule.'),
  });

  const toggleRuleMutation = useMutation({
    mutationFn: async (rule: RoutingRuleItem) =>
      (
        await api.patch(`/government/routing-rules/${rule.id}`, {
          is_active: !rule.is_active,
        })
      ).data,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['routing-rules'] }),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/government/routing-rules/${id}`)).data,
    onSuccess: () => {
      toast.success('Routing rule removed.');
      void queryClient.invalidateQueries({ queryKey: ['routing-rules'] });
    },
  });

  return (
    <div className="space-y-4 rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
          <GitBranch className="h-4 w-4 text-[#176B4D]" />
          <span>Department Routing Rules ({rules.length})</span>
        </div>
        <span className="text-xs text-[#68766F]">
          Ward-specific rules take priority over global category rules.
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!ruleCategoryId || !rulePrimaryDeptId) {
            toast.info('Select both a category and primary department.');
            return;
          }
          createRuleMutation.mutate();
        }}
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6"
      >
        <select
          aria-label="Rule Category"
          value={ruleCategoryId}
          onChange={(e) => setRuleCategoryId(e.target.value)}
          className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-2 text-xs text-[#17231E]"
        >
          <option value="">Category...</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Rule Ward"
          value={ruleWardId}
          onChange={(e) => setRuleWardId(e.target.value)}
          className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-2 text-xs text-[#17231E]"
        >
          <option value="">All Wards</option>
          {wards.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Primary Department"
          value={rulePrimaryDeptId}
          onChange={(e) => setRulePrimaryDeptId(e.target.value)}
          className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-2 text-xs text-[#17231E]"
        >
          <option value="">Primary Dept...</option>
          {departments
            .filter((d) => d.is_active)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Supporting Department"
          value={ruleSupportingDeptId}
          onChange={(e) => setRuleSupportingDeptId(e.target.value)}
          className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-2 text-xs text-[#17231E]"
        >
          <option value="">No Supporting Dept</option>
          {departments
            .filter((d) => d.is_active && d.id !== rulePrimaryDeptId)
            .map((d) => (
              <option key={d.id} value={d.id}>
                + {d.name}
              </option>
            ))}
        </select>
        <input
          type="number"
          min={1}
          max={1000}
          value={rulePriority}
          onChange={(e) => setRulePriority(Number(e.target.value) || 10)}
          aria-label="Rule Priority"
          className="rounded-lg border border-[#E5EBE7] px-2.5 py-2 text-xs text-[#17231E]"
          placeholder="Priority (10)"
        />
        <button
          type="submit"
          disabled={createRuleMutation.isPending}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#176B4D] px-3 py-2 text-xs font-medium text-white hover:bg-[#2E8B68] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Rule
        </button>
      </form>

      {rules.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5EBE7] bg-[#F8FAF9] uppercase text-[#68766F]">
              <tr>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Ward</th>
                <th className="px-3 py-2">Primary Dept</th>
                <th className="px-3 py-2">Supporting</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EBE7]">
              {rules.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium text-[#17231E]">{r.category_name}</td>
                  <td className="px-3 py-2 text-[#68766F]">{r.ward_name}</td>
                  <td className="px-3 py-2 font-medium text-[#176B4D]">{r.primary_department_name}</td>
                  <td className="px-3 py-2 text-[#68766F]">
                    {r.supporting_department_names.length > 0
                      ? r.supporting_department_names.join(', ')
                      : '—'}
                  </td>
                  <td className="px-3 py-2 font-mono">{r.priority}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        r.is_active ? 'bg-[#E8F1EC] text-[#176B4D]' : 'bg-slate-100 text-[#68766F]'
                      }`}
                    >
                      {r.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={() => toggleRuleMutation.mutate(r)}
                      className="rounded border border-[#E5EBE7] px-2 py-0.5 hover:bg-[#F8FAF9]"
                    >
                      {r.is_active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRuleMutation.mutate(r.id)}
                      className="rounded border border-red-200 px-2 py-0.5 text-[#D94B4B] hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
