import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { MapPanel } from '@/components/map/MapPanel';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import type { Issue } from '@/types';

interface WardIntelResponse {
  wards: {
    ward_id: string;
    name: string;
    code: string;
    total: number;
    unresolved: number;
    resolved: number;
    center_lat?: number | null;
    center_lng?: number | null;
  }[];
  category_distribution: { category: string; count: number }[];
  recurring_locations: { address: string; count: number }[];
  issues: Issue[];
}

export function GovernmentWardsPage() {
  const queryClient = useQueryClient();
  const [days, setDays] = useState(30);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['government-wards-intel', days],
    queryFn: async () =>
      (await api.get<WardIntelResponse>('/government/wards/intelligence', { params: { days } }))
        .data,
  });

  const createWardMutation = useMutation({
    mutationFn: async () =>
      api.post('/government/wards', {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        center_lat: lat ? parseFloat(lat) : null,
        center_lng: lng ? parseFloat(lng) : null,
      }),
    onSuccess: () => {
      toast.success('Ward configured.');
      setName('');
      setCode('');
      setLat('');
      setLng('');
      queryClient.invalidateQueries({ queryKey: ['government-wards-intel'] });
    },
    onError: () => toast.error('Failed to create ward.'),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  const issues = data?.issues ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Ward Intelligence &amp; Zones
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Configure municipal wards, inspect recurring hotspots, and track unresolved zone complaints.
          </p>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-xs font-medium text-[#17231E]"
        >
          <option value={7}>Last 7 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={90}>Last 90 Days</option>
          <option value={365}>Last 12 Months</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <MapPanel issues={issues} height="400px" />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !code.trim()) return;
            createWardMutation.mutate();
          }}
          className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs space-y-3 lg:col-span-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#17231E]">
            <MapPin className="h-4 w-4 text-[#176B4D]" />
            <span>Configure Ward / Area</span>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#68766F]">Ward Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Salt Lake Sector V"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#68766F]">Ward Code</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. W-05"
              className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#68766F]">Center Lat</label>
              <input
                type="text"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="22.5776"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#68766F]">Center Lng</label>
              <input
                type="text"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="88.4296"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createWardMutation.isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#176B4D] px-4 py-2 text-xs font-medium text-white hover:bg-[#2E8B68]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Ward
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-semibold text-[#17231E]">Configured Wards ({data?.wards.length ?? 0})</h2>
          <div className="mt-3 divide-y divide-[#E5EBE7]">
            {(data?.wards ?? []).length === 0 ? (
              <p className="py-4 text-xs text-[#68766F]">No wards configured yet. Add one above.</p>
            ) : (
              data!.wards.map((w) => (
                <div key={w.ward_id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-mono text-xs text-[#176B4D]">{w.code}</span>{' '}
                    <span className="font-medium text-[#17231E]">{w.name}</span>
                  </div>
                  <div className="text-xs text-[#68766F]">
                    {w.total} total · {w.unresolved} open
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EBE7] bg-white p-5 shadow-2xs">
          <h2 className="text-sm font-semibold text-[#17231E]">Recurring Problem Locations</h2>
          <div className="mt-3 divide-y divide-[#E5EBE7]">
            {(data?.recurring_locations ?? []).length === 0 ? (
              <p className="py-4 text-xs text-[#68766F]">No recurring addresses in this period.</p>
            ) : (
              data!.recurring_locations.map((loc) => (
                <div key={loc.address} className="flex items-center justify-between py-2.5 text-xs">
                  <span className="truncate text-[#17231E]">{loc.address}</span>
                  <span className="ml-2 shrink-0 rounded-full bg-[#E8F1EC] px-2 py-0.5 font-semibold text-[#176B4D]">
                    {loc.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
