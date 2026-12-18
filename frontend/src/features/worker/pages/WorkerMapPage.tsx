import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Crosshair, ExternalLink, MapPin, Navigation, Route } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Assignment, Issue } from '@/types';
import type { WorkerCoordination } from './WorkerDashboardPage';
import { MapPanel } from '@/components/map/MapPanel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function WorkerMapPage() {
  const [myLoc, setMyLoc] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [routeEta, setRouteEta] = useState<{ km: number; mins: number } | null>(null);

  const { data: assignments = [], isLoading: loadingAssignments } = useQuery({
    queryKey: ['worker-assignments'],
    queryFn: async () => (await api.get<Assignment[]>('/assignments/me')).data,
  });

  const { data: coordinations = [], isLoading: loadingCoords } = useQuery({
    queryKey: ['worker-coordinations'],
    queryFn: async () => (await api.get<WorkerCoordination[]>('/government/my-coordinations')).data,
  });

  const isLoading = loadingAssignments || loadingCoords;

  const active = useMemo(() => {
    const primaryList = assignments
      .filter((a) => a.status === 'pending' || a.status === 'accepted')
      .map((a) => ({ id: a.id, issue: a.issue }));

    const seenIssueIds = new Set(primaryList.map((p) => p.issue?.id).filter(Boolean));
    const coordList = coordinations
      .filter((c) => c.status !== 'completed' && c.latitude != null && c.longitude != null && !seenIssueIds.has(c.issue_id))
      .map((c) => ({
        id: c.id,
        issue: {
          id: c.issue_id,
          report_code: c.report_code,
          reporter_id: '',
          title: c.issue_title,
          description: c.task_description,
          severity: c.issue_severity ?? 'medium',
          status: (c.issue_status as Issue['status']) ?? 'assigned',
          latitude: c.latitude!,
          longitude: c.longitude!,
          address: c.issue_address ?? undefined,
          created_at: c.created_at,
          updated_at: c.updated_at ?? c.created_at,
        } as Issue,
      }));

    const list = [...primaryList, ...coordList];
    if (!myLoc) return list;
    return [...list].sort((a, b) => {
      if (!a.issue || !b.issue) return 0;
      const da = haversineKm(myLoc[0], myLoc[1], a.issue.latitude, a.issue.longitude);
      const db = haversineKm(myLoc[0], myLoc[1], b.issue.latitude, b.issue.longitude);
      return da - db;
    });
  }, [assignments, coordinations, myLoc]);

  const mappedIssues: Issue[] = useMemo(
    () => active.map((a) => a.issue).filter((i): i is Issue => Boolean(i)),
    [active],
  );

  const focusedIssue = useMemo(
    () => mappedIssues.find((i) => i.id === selectedId) ?? mappedIssues[0],
    [mappedIssues, selectedId],
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMyLoc([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
        toast.success('GPS location updated — stops sorted by nearest distance.');
      },
      () => {
        setLocating(false);
        toast.error('Unable to access GPS location. Please allow location permission.');
      },
    );
  };

  useEffect(() => {
    if (!myLoc || !focusedIssue) return;
    const fallback: [number, number][] = [
      myLoc,
      [focusedIssue.latitude, focusedIssue.longitude],
    ];
    let cancelled = false;
    fetch(
      `https://router.project-osrm.org/route/v1/driving/${myLoc[1]},${myLoc[0]};${focusedIssue.longitude},${focusedIssue.latitude}?overview=full&geometries=geojson`,
    )
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates as [number, number][] | undefined;
        if (coords && coords.length >= 2) {
          setRouteCoords(coords.map(([lng, lat]) => [lat, lng]));
          setRouteEta({
            km: Math.round((route.distance / 1000) * 10) / 10,
            mins: Math.max(1, Math.round(route.duration / 60)),
          });
        } else {
          setRouteCoords(fallback);
          setRouteEta(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRouteCoords(fallback);
          setRouteEta(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [myLoc, focusedIssue]);

  if (isLoading) return <LoadingSkeleton rows={5} />;

  // Build multi-stop Google Maps route URL when 2+ stops exist
  const multiStopRouteUrl = (() => {
    if (mappedIssues.length === 0) return null;
    const last = mappedIssues[mappedIssues.length - 1];
    const waypoints = mappedIssues
      .slice(0, -1)
      .map((i) => `${i.latitude},${i.longitude}`)
      .join('|');
    const originParam = myLoc ? `&origin=${myLoc[0]},${myLoc[1]}` : '';
    const wpParam = waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : '';
    return `https://www.google.com/maps/dir/?api=1${originParam}&destination=${last.latitude},${last.longitude}${wpParam}`;
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">
            Route &amp; Site Map
          </h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Optimize your field route, check distances from your GPS, and launch turn-by-turn navigation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={locating}
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-3.5 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9] disabled:opacity-50"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#176B4D]" />
            {locating ? 'Locating...' : myLoc ? 'Refresh GPS' : 'Use My Location'}
          </button>
          {multiStopRouteUrl && mappedIssues.length > 1 && (
            <a
              href={multiStopRouteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2E8B68]"
            >
              <Route className="h-3.5 w-3.5" />
              Launch Full Route ({mappedIssues.length} stops)
            </a>
          )}
        </div>
      </div>

      {mappedIssues.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No active site locations"
          description="When an administrator dispatches tasks to you, their map pins and directions will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <MapPanel
              issues={mappedIssues}
              center={[focusedIssue.latitude, focusedIssue.longitude]}
              zoom={selectedId ? 16 : 13}
              height="500px"
              userLocation={myLoc}
              routePositions={routeCoords}
            />
          </div>

          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#17231E]">
                Active Stops ({mappedIssues.length})
              </h2>
              {myLoc && (
                <span className="text-[11px] font-medium text-[#176B4D]">
                  Sorted by nearest GPS
                </span>
              )}
            </div>
            {active.map((a, idx) => {
              const issue = a.issue;
              if (!issue) return null;
              const isSelected = focusedIssue?.id === issue.id;
              const distKm = myLoc
                ? haversineKm(myLoc[0], myLoc[1], issue.latitude, issue.longitude)
                : null;
              const originParam = myLoc ? `&origin=${myLoc[0]},${myLoc[1]}` : '';
              const mapsUrl = `https://www.google.com/maps/dir/?api=1${originParam}&destination=${issue.latitude},${issue.longitude}`;
              const thumb = issue.images?.[0]?.public_url;

              return (
                <div
                  key={a.id}
                  onClick={() => setSelectedId(issue.id)}
                  className={`cursor-pointer rounded-xl border bg-white p-4 shadow-2xs transition-colors space-y-3 ${
                    isSelected ? 'border-[#176B4D] ring-1 ring-[#176B4D]/20' : 'border-[#E5EBE7] hover:border-[#176B4D]/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 text-[11px] font-semibold text-[#176B4D]">
                        Stop #{idx + 1}
                      </span>
                      <span className="font-mono text-xs text-[#68766F]">{issue.report_code}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isSelected && routeEta ? (
                        <span className="rounded-md bg-[#E8F1EC] px-2 py-0.5 text-[11px] font-semibold text-[#176B4D]">
                          {routeEta.km} km · ~{routeEta.mins} min
                        </span>
                      ) : distKm !== null ? (
                        <span className="rounded-md bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-medium text-[#17231E]">
                          {distKm.toFixed(1)} km away
                        </span>
                      ) : null}
                      <PriorityBadge severity={issue.severity} />
                      <StatusBadge status={issue.status} />
                    </div>
                  </div>

                  <div className="flex gap-3">
                    {thumb && (
                      <img
                        src={thumb}
                        alt={issue.title}
                        className="h-14 w-14 shrink-0 rounded-lg border border-[#E5EBE7] object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-sm font-semibold text-[#17231E]">{issue.title}</div>
                      {issue.address && (
                        <p className="flex items-start gap-1.5 text-xs text-[#68766F]">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
                          <span>{issue.address}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Get Directions
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <Link
                      to={`/worker/tasks/${issue.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      Open Task
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
