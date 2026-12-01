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

        {issues.map((issue) => (
          <Marker key={issue.id} position={[issue.latitude, issue.longitude]}>
            <Popup>
              <div className="min-w-[200px] space-y-2 p-1">
                <div className="text-xs font-mono text-[#68766F]">{issue.report_code}</div>
                <div className="text-sm font-semibold text-[#17231E]">{issue.title}</div>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={issue.status} />
                  <PriorityBadge severity={issue.severity} />
                </div>
                {issue.address && (
                  <div className="text-xs text-[#68766F]">{issue.address}</div>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
