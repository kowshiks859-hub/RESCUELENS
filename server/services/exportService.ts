import type { Mission } from '../../shared/types.js';

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) and escape RFC-4180 CSV fields.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

export function missionToCsv(mission: Mission): string {
  const headers = [
    'mission_id',
    'mission_name',
    'illustrative_sample',
    'active_scenario',
    'priority_rank',
    'priority_category',
    'zone_id',
    'zone_name',
    'potential_impact_score',
    'evidence_confidence_score',
    'composite_priority_score',
    'high_impact_uncertain_flag',
    'verification_status',
    'latitude',
    'longitude',
    'coordinate_provenance',
    'coordinate_quality',
    'estimated_error_meters',
    'coordinates_validated',
    'what_observed',
    'why_it_matters',
    'what_to_verify',
    'suggested_response',
    'accessibility_considerations',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const pri of mission.priorities) {
    rows.push(
      [
        mission.id,
        mission.name,
        mission.isIllustrativeSample ? 'YES_ILLUSTRATIVE_SAMPLE' : 'NO',
        mission.activeScenario,
        pri.rank,
        pri.category,
        pri.zoneId,
        pri.zoneName,
        pri.potentialImpactScore,
        pri.evidenceConfidenceScore,
        pri.compositePriorityScore,
        pri.highImpactUncertainFlag ? 'TRUE' : 'FALSE',
        pri.verificationStatus,
        pri.location ? pri.location.lat : 'UNAVAILABLE',
        pri.location ? pri.location.lon : 'UNAVAILABLE',
        pri.location ? pri.location.provenance : 'unavailable',
        pri.location ? pri.location.quality : 'unavailable',
        pri.location?.estimatedErrorMeters ?? 'N/A',
        pri.location?.validated ? 'TRUE' : 'FALSE',
        pri.whatObserved,
        pri.whyItMatters,
        pri.whatToVerify.join(' | '),
        pri.suggestedResponse,
        pri.accessibilityConsiderations,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return rows.join('\r\n');
}

export interface GeoJsonFeature {
  type: 'Feature';
  id: string;
  geometry:
    | { type: 'Point'; coordinates: [number, number] }
    | { type: 'Polygon'; coordinates: [number, number][][] }
    | { type: 'LineString'; coordinates: [number, number][] };
  properties: Record<string, unknown>;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  metadata: {
    missionId: string;
    missionName: string;
    isIllustrativeSample: boolean;
    disclaimer: string;
    activeScenario: string;
    exportedAt: string;
    omittedUngeoreferencedDetections: number;
    targetMeanPositionalErrorMeters: number;
    estimatedMeanErrorMeters: number | null;
  };
  features: GeoJsonFeature[];
}

export function missionToGeoJson(mission: Mission): GeoJsonFeatureCollection {
  const features: GeoJsonFeature[] = [];
  let omittedUngeoreferencedDetections = 0;

  // 1. Georeferenced Detections (GeoJSON strictly uses [lon, lat])
  for (const det of mission.detections) {
    if (!det.location) {
      omittedUngeoreferencedDetections += 1;
      continue;
    }

    features.push({
      type: 'Feature',
      id: det.id,
      geometry: {
        type: 'Point',
        coordinates: [det.location.lon, det.location.lat],
      },
      properties: {
        featureKind: 'detection',
        objectClass: det.objectClass,
        label: det.label,
        confidence: det.confidence,
        timestamp: det.timestamp,
        zoneId: det.zoneId,
        damageSeverity: det.damageAssessment.severity,
        provenance: det.location.provenance,
        coordinateQuality: det.location.quality,
        estimatedErrorMeters: det.location.estimatedErrorMeters,
        validated: det.location.validated,
        isIllustrativeSample: det.isIllustrativeSample,
      },
    });
  }

  // 2. Priority Zones & Corridors
  for (const zone of mission.zones) {
    if (!zone.coordinates || zone.coordinates.length === 0) continue;
    const priority = mission.priorities.find((p) => p.zoneId === zone.id);

    if (zone.geometryType === 'polygon' && zone.coordinates.length >= 3) {
      const ring = zone.coordinates.map(([lat, lon]): [number, number] => [lon, lat]);
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([...first]);
      }
      features.push({
        type: 'Feature',
        id: zone.id,
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: {
          featureKind: 'zone',
          zoneType: zone.zoneType,
          name: zone.name,
          status: zone.status,
          accessConstraint: zone.accessConstraint,
          priorityRank: priority?.rank ?? null,
          priorityCategory: priority?.category ?? null,
          potentialImpactScore: priority?.potentialImpactScore ?? null,
          evidenceConfidenceScore: priority?.evidenceConfidenceScore ?? null,
          isIllustrativeSample: zone.isIllustrativeSample,
        },
      });
    } else if (zone.geometryType === 'polyline' && zone.coordinates.length >= 2) {
      features.push({
        type: 'Feature',
        id: zone.id,
        geometry: {
          type: 'LineString',
          coordinates: zone.coordinates.map(([lat, lon]): [number, number] => [lon, lat]),
        },
        properties: {
          featureKind: 'corridor',
          zoneType: zone.zoneType,
          name: zone.name,
          status: zone.status,
          accessConstraint: zone.accessConstraint,
          priorityRank: priority?.rank ?? null,
          isIllustrativeSample: zone.isIllustrativeSample,
        },
      });
    } else {
      const [lat, lon] = zone.coordinates[0];
      features.push({
        type: 'Feature',
        id: zone.id,
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          featureKind: 'facility',
          zoneType: zone.zoneType,
          facilityKind: zone.facilityKind ?? null,
          name: zone.name,
          status: zone.status,
          accessConstraint: zone.accessConstraint,
          priorityRank: priority?.rank ?? null,
          isIllustrativeSample: zone.isIllustrativeSample,
        },
      });
    }
  }

  return {
    type: 'FeatureCollection',
    metadata: {
      missionId: mission.id,
      missionName: mission.name,
      isIllustrativeSample: mission.isIllustrativeSample,
      disclaimer: mission.disclaimer,
      activeScenario: mission.activeScenario,
      exportedAt: new Date().toISOString(),
      omittedUngeoreferencedDetections,
      targetMeanPositionalErrorMeters: mission.georeferenceSummary.targetMeanErrorMeters,
      estimatedMeanErrorMeters: mission.georeferenceSummary.estimatedMeanErrorMeters,
    },
    features,
  };
}
