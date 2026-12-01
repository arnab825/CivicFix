import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Department, IssueCategory } from '@/types';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

export function AdminDepartmentsPage() {
  const queryClient = useQueryClient();
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptEmail, setDeptEmail] = useState('');
  const [catName, setCatName] = useState('');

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
        icon: 'tag',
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
              placeholder="traffic@civicfix.demo"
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
              {departments.map((d) => (
                <tr key={d.id} className="hover:bg-[#F8FAF9]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#17231E]">{d.name}</div>
                    {d.description && (
                      <div className="text-xs text-[#68766F]">{d.description}</div>
                    )}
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
              ))}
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
            className="flex items-center gap-2"
          >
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
          {categories.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-1.5 text-xs font-medium text-[#17231E]"
            >
              <span>{c.name}</span>
              <span className="font-mono text-[10px] text-[#68766F]">({c.slug})</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
