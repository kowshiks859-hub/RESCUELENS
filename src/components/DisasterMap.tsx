import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, LocateFixed } from 'lucide-react';
import type { Detection, PriorityItem, SampleResource, ZoneFeature } from '@shared/types';

interface DisasterMapProps {
  detections: Detection[];
  zones: ZoneFeature[];
  priorities?: PriorityItem[];
  resources?: SampleResource[];
  selectedDetectionId?: string | null;
  selectedZoneId?: string | null;
  onSelectDetection?: (detection: Detection) => void;
  onSelectZone?: (zoneId: string) => void;
  heightClass?: string;
}

/**
 * Offline-safe tactical grid base layer so Leaflet renders crisp geospatial coordinates
 * and vector overlays even without external tile network access.
 */
function createTacticalGridLayer(): L.GridLayer {
  const Grid = L.GridLayer.extend({
    createTile(coords: L.Coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0D1624';
        ctx.fillRect(0, 0, size.x, size.y);

        // Sub-grid
        ctx.strokeStyle = 'rgba(38, 60, 88, 0.35)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= size.x; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, size.y);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(size.x, i);
          ctx.stroke();
        }

        // Major tile border
        ctx.strokeStyle = 'rgba(73, 184, 138, 0.14)';
        ctx.strokeRect(0, 0, size.x, size.y);

        ctx.fillStyle = 'rgba(126, 144, 166, 0.35)';
        ctx.font = '10px monospace';
        ctx.fillText(`${coords.z}/${coords.x}/${coords.y}`, 8, 16);
      }
      return tile;
    },
  });
  return new (Grid as unknown as { new (): L.GridLayer })();
}

export const DisasterMap: React.FC<DisasterMapProps> = ({
  detections,
  zones,
  priorities = [],
  resources = [],
  selectedDetectionId,
  selectedZoneId,
  onSelectDetection,
  onSelectZone,
  heightClass = 'h-[430px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.Layer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const [tileMode, setTileMode] = useState<'tactical' | 'osm'>('tactical');
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lon: number } | null>(
    null
  );

  const georefDetections = useMemo(
    () => detections.filter((d) => d.location !== null),
    [detections]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [44.9772, -93.2652],
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
    });

    const tactical = createTacticalGridLayer();
    tactical.addTo(map);
    baseLayerRef.current = tactical;

    const overlayGroup = L.layerGroup().addTo(map);
    overlayGroupRef.current = overlayGroup;

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: ev.latlng.lat, lon: ev.latlng.lng });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch basemap layer when toggled
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
    }

    if (tileMode === 'osm') {
      const osm = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          attribution: '&copy; OpenStreetMap &copy; CARTO',
          maxZoom: 19,
        }
      );
      osm.addTo(map);
      osm.bringToBack();
      baseLayerRef.current = osm;
    } else {
      const tactical = createTacticalGridLayer();
      tactical.addTo(map);
      tactical.bringToBack();
      baseLayerRef.current = tactical;
    }
  }, [tileMode]);

  const fitMissionBounds = () => {
    const map = mapRef.current;
    if (!map) return;

    const points: [number, number][] = [];
    for (const d of georefDetections) {
      if (d.location) points.push([d.location.lat, d.location.lon]);
    }
    for (const z of zones) {
      for (const pt of z.coordinates) points.push(pt);
    }

    if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 16 });
    }
  };

  // Render overlays whenever mission data or selection changes
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    // 1. Zones, Roads, Bridges, Facilities
    for (const zone of zones) {
      const priority = priorities.find((p) => p.zoneId === zone.id);
      const isZoneSelected = selectedZoneId === zone.id;

      if (zone.geometryType === 'polygon' && zone.coordinates.length >= 3) {
        const fillColor =
          priority?.category === 'immediate_life_safety'
            ? '#E35858'
            : priority?.category === 'urgent_verification'
            ? '#EAB83E'
            : '#5CA4EA';

        const poly = L.polygon(zone.coordinates, {
          color: isZoneSelected ? '#F4F6F8' : fillColor,
          weight: isZoneSelected ? 3 : 1.5,
          fillColor,
          fillOpacity: isZoneSelected ? 0.28 : 0.16,
          dashArray: priority?.highImpactUncertainFlag ? '6 4' : undefined,
        });

        poly.bindTooltip(
          `<div><strong>${zone.name}</strong><br/>${zone.status}${
            priority ? `<br/>Priority #${priority.rank}` : ''
          }</div>`,
          { sticky: true }
        );
        poly.on('click', () => onSelectZone?.(zone.id));
        poly.addTo(group);
        zone.coordinates.forEach((pt) => boundsPoints.push(pt));
      } else if (zone.geometryType === 'polyline' && zone.coordinates.length >= 2) {
        const isBridge = zone.zoneType === 'bridge';
        const isBlocked =
          zone.status.toLowerCase().includes('blocked') ||
          zone.status.toLowerCase().includes('compromised');
        const lineColor = isBridge
          ? '#EAB83E'
          : isBlocked
          ? '#E35858'
          : '#49B88A';

        const line = L.polyline(zone.coordinates, {
          color: lineColor,
          weight: isZoneSelected ? 6 : isBridge ? 5 : 4,
          dashArray: isBridge || isBlocked ? '8 6' : undefined,
          opacity: 0.9,
        });
        line.bindTooltip(
          `<div><strong>${zone.name}</strong><br/>${zone.status}<br/><small>${zone.accessConstraint}</small></div>`,
          { sticky: true }
        );
        line.on('click', () => onSelectZone?.(zone.id));
        line.addTo(group);
        zone.coordinates.forEach((pt) => boundsPoints.push(pt));
      } else if (zone.coordinates.length >= 1) {
        const [lat, lon] = zone.coordinates[0];
        boundsPoints.push([lat, lon]);
        const facilityColor =
          zone.facilityKind === 'hospital' ? '#5CA4EA' : '#49B88A';

        const marker = L.circleMarker([lat, lon], {
          radius: isZoneSelected ? 11 : 8,
          color: '#F4F6F8',
          weight: 2,
          fillColor: facilityColor,
          fillOpacity: 0.9,
        });
        marker.bindTooltip(
          `<div><strong>${zone.name}</strong><br/>${zone.status}</div>`
        );
        marker.on('click', () => onSelectZone?.(zone.id));
        marker.addTo(group);
      }
    }

    // 2. Sample resource staging points (distinct diamond/ring marker)
    for (const res of resources) {
      const rMarker = L.circleMarker(res.coordinates, {
        radius: 6,
        color: '#EAB83E',
        weight: 2,
        fillColor: '#111B2A',
        fillOpacity: 1,
      });
      rMarker.bindTooltip(
        `<div><strong>${res.name}</strong><br/>${res.baseLocationName}<br/><em>Illustrative Sample Unit</em></div>`
      );
      rMarker.addTo(group);
    }

    // 3. Detection markers
    for (const det of georefDetections) {
      if (!det.location) continue;
      const isSelected = det.id === selectedDetectionId;
      boundsPoints.push([det.location.lat, det.location.lon]);

      const color =
        det.damageAssessment.severity === 'severe'
          ? '#E35858'
          : det.damageAssessment.severity === 'uncertain'
          ? '#EAB83E'
          : det.damageAssessment.severity === 'moderate'
          ? '#F09A3E'
          : '#49B88A';

      if (isSelected) {
        L.circleMarker([det.location.lat, det.location.lon], {
          radius: 17,
          color: '#EAB83E',
          weight: 2,
          fillColor: '#EAB83E',
          fillOpacity: 0.18,
        }).addTo(group);
      }

      const marker = L.circleMarker([det.location.lat, det.location.lon], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? '#F4F6F8' : '#111B2A',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div style="min-width:200px">
          <div style="font-weight:600;margin-bottom:4px">${det.label}</div>
          <div style="font-size:11px;color:#B2C0D1">Conf: ${Math.round(
            det.confidence * 100
          )}% • Severity: ${det.damageAssessment.severity.toUpperCase()}</div>
          <div style="font-size:11px;font-family:monospace;margin-top:4px">${det.location.lat.toFixed(
            5
          )}, ${det.location.lon.toFixed(5)}</div>
          <div style="font-size:10px;color:#EAB83E;margin-top:3px">${det.location.provenance.replace(
            '_',
            ' '
          )} (±${det.location.estimatedErrorMeters ?? '?'}m, unvalidated)</div>
        </div>`
      );

      marker.on('click', () => {
        onSelectDetection?.(det);
      });
      marker.addTo(group);

      if (isSelected) {
        map.panTo([det.location.lat, det.location.lon], { animate: true });
      }
    }

    if (!selectedDetectionId && boundsPoints.length > 0) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 16 });
    }
  }, [
    georefDetections,
    zones,
    priorities,
    resources,
    selectedDetectionId,
    selectedZoneId,
    onSelectDetection,
    onSelectZone,
  ]);

  return (
    <div className="relative overflow-hidden rounded-lg border border-[#263C58] bg-[#0D1624]">
      {/* Map Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263C58] bg-[#162336] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#F4F6F8]">Geospatial Context Map</span>
          <span className="rounded bg-[#111B2A] px-2 py-0.5 font-mono-tech text-[11px] text-[#B2C0D1]">
            {georefDetections.length} georeferenced / {detections.length} total
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTileMode((m) => (m === 'tactical' ? 'osm' : 'tactical'))}
            className="inline-flex items-center gap-1 rounded border border-[#263C58] bg-[#1B2B42] px-2.5 py-1 text-[11px] text-[#B2C0D1] hover:border-[#EAB83E]/50 hover:text-[#F4F6F8]"
          >
            <Layers className="h-3.5 w-3.5" />
            {tileMode === 'tactical' ? 'Vector Grid (Offline Safe)' : 'Dark Basemap Tiles'}
          </button>
          <button
            type="button"
            onClick={fitMissionBounds}
            className="inline-flex items-center gap-1 rounded border border-[#263C58] bg-[#1B2B42] px-2.5 py-1 text-[11px] text-[#B2C0D1] hover:border-[#EAB83E]/50 hover:text-[#F4F6F8]"
            title="Fit map to mission bounds"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Fit Bounds
          </button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className={`relative w-full ${heightClass}`}>
        <div ref={containerRef} className="h-full w-full" aria-label="Disaster assessment interactive map" />

        {georefDetections.length === 0 && zones.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-[#111B2A]/80 p-6 text-center">
            <div className="max-w-sm rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
              <p className="text-sm font-medium text-[#F4F6F8]">
                No Valid Coordinates Available
              </p>
              <p className="mt-1 text-xs text-[#B2C0D1]">
                Detections without valid GNSS/orientation metadata are intentionally excluded from map plotting rather than assigned fabricated coordinates.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Legend & Coordinate Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#263C58] bg-[#162336] px-3 py-2 text-[11px] text-[#B2C0D1]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E35858]" /> Severe / Blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EAB83E]" /> Uncertain / Bridge
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#5CA4EA]" /> Critical Facility
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#49B88A]" /> Passable / Low
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-[#EAB83E] bg-[#111B2A]" /> Sample Unit
          </span>
        </div>
        <div className="font-mono-tech text-[#7E90A6]">
          {cursorCoords
            ? `${cursorCoords.lat.toFixed(5)}, ${cursorCoords.lon.toFixed(5)}`
            : 'Hover map for WGS84 coords'}
        </div>
      </div>
    </div>
  );
};
