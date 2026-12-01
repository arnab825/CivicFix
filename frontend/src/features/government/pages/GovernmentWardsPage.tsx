import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { MapPanel, type MapZone } from '@/components/map/MapPanel';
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
    radius_km?: number | null;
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
  const [radiusKm, setRadiusKm] = useState(2.5);
  const [lookingUp, setLookingUp] = useState(false);
  const [focusedCenter, setFocusedCenter] = useState<[number, number] | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['government-wards-intel', days],
    queryFn: async () =>
      (await api.get<WardIntelResponse>('/government/wards/intelligence', { params: { days } }))
        .data,
  });

  const handleLookupArea = async () => {
    if (!name.trim()) {
      toast.info('Enter a ward or area name first.');
      return;
    }
    setLookingUp(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(name.trim())}`,
      );
      const hits = (await res.json()) as { lat: string; lon: string; display_name: string }[];
      if (hits.length > 0) {
        setLat(Number(hits[0].lat).toFixed(5));
        setLng(Number(hits[0].lon).toFixed(5));
        if (!code.trim()) {
          const initials = name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('');
          setCode(`W-${initials || '01'}`);
        }
        toast.success(`Located "${name.trim()}" on the map.`);
      } else {
        toast.error('Area not found — click directly on the map to set the ward center.');
      }
    } catch {
      toast.error('Map lookup failed — click directly on the map instead.');
    } finally {
      setLookingUp(false);
    }
  };

  const createWardMutation = useMutation({
    mutationFn: async () =>
      api.post('/government/wards', {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        center_lat: lat ? parseFloat(lat) : null,
        center_lng: lng ? parseFloat(lng) : null,
        radius_km: radiusKm,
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

  const deleteWardMutation = useMutation({
    mutationFn: async (wardId: string) => api.delete(`/government/wards/${wardId}`),
    onSuccess: () => {
      toast.success('Ward removed.');
      queryClient.invalidateQueries({ queryKey: ['government-wards-intel'] });
    },
    onError: () => toast.error('Failed to remove ward.'),
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  const issues = data?.issues ?? [];
  const parsedLat = lat ? parseFloat(lat) : NaN;
  const parsedLng = lng ? parseFloat(lng) : NaN;
  const hasPreviewCenter = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);

  const zones: MapZone[] = [
    ...(data?.wards ?? [])
      .filter((w) => w.center_lat != null && w.center_lng != null)
      .map((w) => ({
        id: w.ward_id,
        name: w.name,
        code: w.code,
        center_lat: w.center_lat!,
        center_lng: w.center_lng!,
        radius_km: w.radius_km ?? 2.5,
      })),
    ...(hasPreviewCenter
      ? [
          {
            id: 'preview-ward',
            name: name.trim() || 'New Ward Preview',
            code: code.trim().toUpperCase() || 'NEW',
            center_lat: parsedLat,
            center_lng: parsedLng,
            radius_km: radiusKm,
            isPreview: true,
          },
        ]
      : []),
  ];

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
          <MapPanel
            issues={issues}
            height="420px"
            selectable
            center={hasPreviewCenter ? [parsedLat, parsedLng] : focusedCenter ?? undefined}
            selectedPosition={hasPreviewCenter ? [parsedLat, parsedLng] : null}
            onSelectPosition={(newLat, newLng) => {
              setFocusedCenter(null);
              setLat(newLat.toFixed(5));
              setLng(newLng.toFixed(5));
            }}
            zones={zones}
          />
          <p className="mt-1.5 text-xs text-[#68766F]">
            Tip: Click anywhere on the map or use <strong>Find</strong> to set the ward center and preview its coverage circle.
          </p>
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
            <label className="block text-xs font-medium text-[#68766F]">Ward / Area Name</label>
            <div className="mt-1 flex gap-1.5">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Salt Lake Sector V"
                className="min-w-0 flex-1 rounded-lg border border-[#E5EBE7] px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={lookingUp}
                onClick={handleLookupArea}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-2.5 py-2 text-xs font-medium text-[#176B4D] hover:bg-[#E8F1EC] disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" />
                {lookingUp ? '...' : 'Find'}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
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
            <div>
              <label className="block text-xs font-medium text-[#68766F]">Coverage Radius</label>
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-white px-3 py-2 text-sm"
              >
                <option value={1}>1.0 km</option>
                <option value={2.5}>2.5 km</option>
                <option value={5}>5.0 km</option>
                <option value={10}>10.0 km</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-[#68766F]">Center Lat (Auto)</label>
              <input
                type="text"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="Click map / Find"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#68766F]">Center Lng (Auto)</label>
              <input
                type="text"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="Click map / Find"
                className="mt-1 w-full rounded-lg border border-[#E5EBE7] bg-[#F8FAF9] px-3 py-2 text-xs"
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
                <div key={w.ward_id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      if (w.center_lat != null && w.center_lng != null) {
                        setFocusedCenter([w.center_lat, w.center_lng]);
                        toast.info(`Centered map on ${w.name} (${w.code})`);
                      }
                    }}
                    className="text-left hover:underline"
                  >
                    <span className="font-mono text-xs text-[#176B4D]">{w.code}</span>{' '}
                    <span className="font-medium text-[#17231E]">{w.name}</span>
                  </button>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-[#68766F]">
                      {w.total} total · {w.unresolved} open
                    </span>
                    <button
                      type="button"
                      title="Delete ward"
                      onClick={() => deleteWardMutation.mutate(w.ward_id)}
                      className="rounded p-1 text-[#68766F] hover:bg-red-50 hover:text-[#D94B4B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
