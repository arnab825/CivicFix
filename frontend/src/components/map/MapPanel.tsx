import { useEffect, useState } from 'react';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import type { Issue } from '@/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PriorityBadge } from '@/components/ui/PriorityBadge';

// Fix default Leaflet marker icon paths in Vite
const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = defaultIcon;

function getIssueMarkerIcon(issue: Issue): L.DivIcon {
  const isResolved = issue.status === 'resolved' || issue.status === 'closed';
  const isWorking = issue.status === 'in_progress' || issue.status === 'assigned';
  const isCriticalOrRejected =
    issue.status === 'rejected' || (!isResolved && issue.severity === 'critical');

  let bg = '#475569'; // Submitted / Verified slate blue
  let innerSvg = '<circle cx="12" cy="11" r="3.5" fill="white"/>';
  let pulse = '';

  if (isResolved) {
    bg = '#176B4D';
    innerSvg =
      '<path d="M8.5 11.5l2.3 2.3 4.7-4.8" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
  } else if (isWorking) {
    bg = '#D99A27';
    innerSvg =
      '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(4 3) scale(0.65)"/>';
    pulse =
      '<span style="position:absolute;inset:-4px;border-radius:9999px;background:rgba(217,154,39,0.35);animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>';
  } else if (isCriticalOrRejected) {
    bg = '#D94B4B';
    innerSvg =
      '<path d="M12 8v4m0 3.5h.01" stroke="white" stroke-width="2.4" stroke-linecap="round"/>';
  }

  return L.divIcon({
    className: 'civicfix-status-marker',
    iconSize: [32, 36],
    iconAnchor: [16, 34],
    popupAnchor: [0, -30],
    html: `<div style="position:relative;width:32px;height:36px;display:flex;align-items:center;justify-content:center;">
      ${pulse}
      <svg width="32" height="36" viewBox="0 0 24 28" style="position:relative;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.28));">
        <path d="M12 0C5.4 0 0 5.4 0 12c0 8.5 12 16 12 16s12-7.5 12-16C24 5.4 18.6 0 12 0z" fill="${bg}" stroke="white" stroke-width="1.5"/>
        ${innerSvg}
      </svg>
    </div>`,
  });
}

export interface MapZone {
  id: string;
  name: string;
  code: string;
  center_lat: number;
  center_lng: number;
  radius_km?: number;
  isPreview?: boolean;
}

interface MapPanelProps {
  issues?: Issue[];
  center?: [number, number];
  zoom?: number;
  height?: string;
  selectable?: boolean;
  selectedPosition?: [number, number] | null;
  onSelectPosition?: (lat: number, lng: number) => void;
  userLocation?: [number, number] | null;
  routePositions?: [number, number][];
  zones?: MapZone[];
}

function LocationPicker({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function ZoomTracker({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMapEvents({
    zoomend() {
      onZoom(map.getZoom());
    },
  });
  return null;
}

function createClusterIcon(count: number): L.DivIcon {
  const size = count >= 100 ? 44 : count >= 10 ? 38 : 32;
  return L.divIcon({
    className: 'civicfix-cluster-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#176B4D;color:white;border:3px solid white;box-shadow:0 3px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;">${count >= 1000 ? `${Math.floor(count / 1000)}k+` : count}</div>`,
  });
}

function RecenterMap({
  center,
  fitPoints,
}: {
  center: [number, number];
  fitPoints?: [number, number][];
}) {
  const map = useMap();
  useEffect(() => {
    if (fitPoints && fitPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(fitPoints), { padding: [40, 40], maxZoom: 15 });
    } else {
      map.setView(center);
    }
  }, [center, fitPoints, map]);
  return null;
}

export function MapPanel({
  issues = [],
  center,
  zoom = 13,
  height = '420px',
  selectable = false,
  selectedPosition = null,
  onSelectPosition,
  userLocation = null,
  routePositions,
  zones = [],
}: MapPanelProps) {
  const [userCenter, setUserCenter] = useState<[number, number]>(center ?? [20.5937, 78.9629]);
  const [detectedPos, setDetectedPos] = useState<[number, number] | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(zoom);

  useEffect(() => {
    if (center) {
      setUserCenter(center);
      return;
    }
    if (issues.length > 0) {
      setUserCenter([issues[0].latitude, issues[0].longitude]);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
          setUserCenter(coords);
          setDetectedPos(coords);
        },
        () => {
          // Keep fallback center if permission denied
        }
      );
    }
  }, [center, issues]);

  return (
    <div
      className="relative isolate overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs"
      style={{ height }}
    >
      {/* Floating Map Legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-[1000] rounded-lg border border-[#E5EBE7] bg-white/95 px-3 py-2 text-[11px] shadow-sm backdrop-blur-xs">
        <div className="font-semibold text-[#17231E]">Map Legend (Status &amp; Categories)</div>
        <div className="mt-1 flex flex-wrap items-center gap-3 text-[#68766F]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
            Submitted
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D99A27]" />
            In Progress
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#176B4D]" />
            Resolved
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D94B4B]" />
            Critical / Rejected
          </span>
        </div>
      </div>
      <MapContainer center={userCenter} zoom={zoom} className="h-full w-full">
          <ZoomTracker onZoom={setCurrentZoom} />
          <RecenterMap
            center={userCenter}
            fitPoints={
              userLocation && issues.length > 0
                ? [userLocation, ...issues.map((i): [number, number] => [i.latitude, i.longitude])]
                : undefined
            }
          />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {userLocation && (
            <CircleMarker
              center={userLocation}
              radius={9}
              pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563EB', fillOpacity: 1 }}
            >
              <Popup>Your Live GPS Location</Popup>
            </CircleMarker>
          )}

          {routePositions && routePositions.length >= 2 && (
            <Polyline
              positions={routePositions}
              pathOptions={{ color: '#176B4D', weight: 4, opacity: 0.85 }}
            />
          )}

          {zones.map((z) => (
            <Circle
              key={z.id}
              center={[z.center_lat, z.center_lng]}
              radius={(z.radius_km ?? 2.5) * 1000}
              pathOptions={{
                color: '#176B4D',
                weight: z.isPreview ? 2 : 1.5,
                dashArray: z.isPreview ? '6 4' : undefined,
                fillColor: '#176B4D',
                fillOpacity: z.isPreview ? 0.14 : 0.08,
              }}
            >
              <Popup>
                <div className="text-xs">
                  <div className="font-semibold text-[#17231E]">
                    {z.name} ({z.code})
                  </div>
                  <div className="text-[#68766F]">Radius: {z.radius_km ?? 2.5} km</div>
                </div>
              </Popup>
            </Circle>
          ))}

          {selectable && onSelectPosition && <LocationPicker onSelect={onSelectPosition} />}

          {selectable && selectedPosition && (
            <Marker position={selectedPosition}>
              <Popup>Selected issue location</Popup>
            </Marker>
          )}

          {!selectable && detectedPos && (
            <Marker position={detectedPos}>
              <Popup>Current / Searched Location</Popup>
            </Marker>
          )}

        {(() => {
          const uniqueIssues = Array.from(new Map(issues.map((i) => [i.id, i])).values());
          const shouldCluster = uniqueIssues.length > 25 && currentZoom < 14;
          if (!shouldCluster) {
            return uniqueIssues.map((issue) => (
              <Marker
                key={issue.id}
                position={[issue.latitude, issue.longitude]}
                icon={getIssueMarkerIcon(issue)}
              >
                <Popup>
                  <div className="min-w-[210px] space-y-2 p-1">
                    <div className="text-xs font-mono text-[#68766F]">{issue.report_code}</div>
                    <div className="text-sm font-semibold text-[#17231E]">{issue.title}</div>
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge status={issue.status} />
                      <PriorityBadge severity={issue.severity} />
                    </div>
                    {(issue.status === 'in_progress' || issue.status === 'assigned') && (
                      <div className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-[#B47A14]">
                        Field crew is actively working on this issue
                      </div>
                    )}
                    {(issue.status === 'resolved' || issue.status === 'closed') && (
                      <div className="rounded-md bg-[#E8F1EC] px-2 py-1 text-[11px] font-medium text-[#176B4D]">
                        Work completed &amp; resolved
                      </div>
                    )}
                    {issue.address && (
                      <div className="text-xs text-[#68766F]">{issue.address}</div>
                    )}
                  </div>
                </Popup>
              </Marker>
            ));
          }

          const cellDeg = Math.max(0.004, 0.08 / Math.pow(2, Math.max(0, currentZoom - 10)));
          const buckets = new Map<string, Issue[]>();
          for (const iss of issues) {
            const key = `${Math.floor(iss.latitude / cellDeg)}:${Math.floor(iss.longitude / cellDeg)}`;
            const arr = buckets.get(key) ?? [];
            arr.push(iss);
            buckets.set(key, arr);
          }

          return Array.from(buckets.entries()).map(([key, group]) => {
            if (group.length === 1) {
              const issue = group[0];
              return (
                <Marker
                  key={issue.id}
                  position={[issue.latitude, issue.longitude]}
                  icon={getIssueMarkerIcon(issue)}
                >
                  <Popup>
                    <div className="min-w-[210px] space-y-2 p-1">
                      <div className="text-xs font-mono text-[#68766F]">{issue.report_code}</div>
                      <div className="text-sm font-semibold text-[#17231E]">{issue.title}</div>
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge status={issue.status} />
                        <PriorityBadge severity={issue.severity} />
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            }
            const avgLat = group.reduce((s, i) => s + i.latitude, 0) / group.length;
            const avgLng = group.reduce((s, i) => s + i.longitude, 0) / group.length;
            return (
              <Marker
                key={`cluster-${key}`}
                position={[avgLat, avgLng]}
                icon={createClusterIcon(group.length)}
                eventHandlers={{
                  click: (e) => {
                    e.target._map?.setView([avgLat, avgLng], Math.min(16, currentZoom + 2));
                  },
                }}
              >
                <Popup>
                  <div className="text-xs">
                    <div className="font-semibold text-[#17231E]">
                      {group.length} reported issues in this area
                    </div>
                    <div className="text-[#68766F]">Click cluster to zoom in</div>
                  </div>
                </Popup>
              </Marker>
            );
          });
        })()}
      </MapContainer>
    </div>
  );
}
