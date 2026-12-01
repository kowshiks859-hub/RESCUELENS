import type { Detection, ZoneFeature } from '../../shared/types.js';
import { haversineDistanceMeters } from './geospatialAgent.js';

export interface SpatialRelationship {
  detectionId: string;
  nearestRoadName: string | null;
  nearestRoadDistanceM: number | null;
  nearestFacilityName: string | null;
  nearestFacilityDistanceM: number | null;
  bridgeDependency: string | null;
  accessIsolationLevel: 'high' | 'moderate' | 'low' | 'unknown';
  spatialSummary: string;
}

function zoneCentroid(zone: ZoneFeature): [number, number] | null {
  if (!zone.coordinates || zone.coordinates.length === 0) return null;
  const sum = zone.coordinates.reduce(
    (acc, pt) => [acc[0] + pt[0], acc[1] + pt[1]],
    [0, 0]
  );
  return [sum[0] / zone.coordinates.length, sum[1] / zone.coordinates.length];
}

/**
 * Spatial Reasoning Agent
 * Deterministically evaluates proximity to roads, bridges, and critical facilities
 * using Haversine geometry. Never fabricates distances when location is unavailable.
 */
export function analyzeSpatialRelationships(
  detections: Detection[],
  zones: ZoneFeature[]
): Map<string, SpatialRelationship> {
  const results = new Map<string, SpatialRelationship>();

  const roads = zones.filter((z) => z.zoneType === 'road_segment');
  const bridges = zones.filter((z) => z.zoneType === 'bridge');
  const facilities = zones.filter((z) => z.zoneType === 'facility');

  for (const det of detections) {
    if (!det.location) {
      results.set(det.id, {
        detectionId: det.id,
        nearestRoadName: null,
        nearestRoadDistanceM: null,
        nearestFacilityName: null,
        nearestFacilityDistanceM: null,
        bridgeDependency: null,
        accessIsolationLevel: 'unknown',
        spatialSummary:
          'Spatial proximity unavailable because detection lacks valid georeferenced coordinates.',
      });
      continue;
    }

    let nearestRoadName: string | null = null;
    let nearestRoadDist: number | null = null;
    for (const r of roads) {
      for (const pt of r.coordinates) {
        const d = haversineDistanceMeters(det.location.lat, det.location.lon, pt[0], pt[1]);
        if (nearestRoadDist === null || d < nearestRoadDist) {
          nearestRoadDist = Math.round(d);
          nearestRoadName = `${r.name} (${r.status})`;
        }
      }
    }

    let nearestFacilityName: string | null = null;
    let nearestFacilityDist: number | null = null;
    for (const f of facilities) {
      const c = zoneCentroid(f);
      if (!c) continue;
      const d = haversineDistanceMeters(det.location.lat, det.location.lon, c[0], c[1]);
      if (nearestFacilityDist === null || d < nearestFacilityDist) {
        nearestFacilityDist = Math.round(d);
        nearestFacilityName = f.name;
      }
    }

    const impactedBridge = bridges.find(
      (b) =>
        b.status.toLowerCase().includes('compromised') ||
        b.status.toLowerCase().includes('submerged') ||
        b.status.toLowerCase().includes('damaged')
    );

    const parentZone = zones.find((z) => z.id === det.zoneId);
    const constraintText = parentZone?.accessConstraint ?? '';

    let accessIsolationLevel: SpatialRelationship['accessIsolationLevel'] = 'moderate';
    if (
      constraintText.toLowerCase().includes('cut off') ||
      constraintText.toLowerCase().includes('boat') ||
      constraintText.toLowerCase().includes('aerial') ||
      det.objectClass === 'damaged_bridge'
    ) {
      accessIsolationLevel = 'high';
    } else if (constraintText.toLowerCase().includes('passable')) {
      accessIsolationLevel = 'low';
    }

    const parts: string[] = [];
    if (nearestRoadName && nearestRoadDist !== null) {
      parts.push(`${nearestRoadDist}m from ${nearestRoadName}`);
    }
    if (nearestFacilityName && nearestFacilityDist !== null) {
      parts.push(`${nearestFacilityDist}m from ${nearestFacilityName}`);
    }
    if (impactedBridge) {
      parts.push(`Corridor depends on ${impactedBridge.name} (${impactedBridge.status})`);
    }

    results.set(det.id, {
      detectionId: det.id,
      nearestRoadName,
      nearestRoadDistanceM: nearestRoadDist,
      nearestFacilityName,
      nearestFacilityDistanceM: nearestFacilityDist,
      bridgeDependency: impactedBridge ? impactedBridge.name : null,
      accessIsolationLevel,
      spatialSummary:
        parts.length > 0
          ? parts.join(' • ')
          : 'No mapped corridor overlays within mission zone.',
    });
  }

  return results;
}
