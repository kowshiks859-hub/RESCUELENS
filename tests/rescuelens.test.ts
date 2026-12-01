import { describe, expect, it } from 'vitest';
import {
  estimateLocationFromMetadata,
  summarizeGeoreferencing,
} from '../server/agents/geospatialAgent.js';
import { validateDetectionRecord } from '../server/agents/visionAgent.js';
import {
  applyPriorityShiftScenario,
  executeAssessmentPipeline,
} from '../server/services/pipelineRunner.js';
import { createIllustrativeSampleMission } from '../server/data/sampleFloodMission.js';
import {
  escapeCsvCell,
  missionToCsv,
  missionToGeoJson,
} from '../server/services/exportService.js';

describe('RescueLens Georeferencing Agent', () => {
  it('never invents coordinates when provenance mode is unavailable or GNSS is missing', () => {
    const bbox = { x: 0.25, y: 0.25, width: 0.2, height: 0.2 };
    const noCoords = estimateLocationFromMetadata(
      bbox,
      { provenanceLabel: 'Missing' },
      'metadata_derived'
    );
    expect(noCoords).toBeNull();

    const modeUnavailable = estimateLocationFromMetadata(
      bbox,
      {
        lat: 44.98,
        lon: -93.26,
        altitudeMeters: 80,
        provenanceLabel: 'User GNSS',
      },
      'unavailable'
    );
    expect(modeUnavailable).toBeNull();
  });

  it('projects coordinates deterministically when valid GNSS and orientation exist and flags unvalidated', () => {
    const loc = estimateLocationFromMetadata(
      { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
      {
        lat: 44.98,
        lon: -93.26,
        altitudeMeters: 70,
        pitchDeg: -90,
        yawDeg: 0,
        fovDeg: 78,
        hdop: 1.2,
        provenanceLabel: 'Test GNSS',
      },
      'metadata_derived'
    );

    expect(loc).not.toBeNull();
    expect(loc!.lat).toBeCloseTo(44.98, 2);
    expect(loc!.lon).toBeCloseTo(-93.26, 2);
    expect(loc!.validated).toBe(false);
    expect(loc!.provenance).toBe('metadata_derived');
    expect(typeof loc!.estimatedErrorMeters).toBe('number');
  });
});

describe('RescueLens Detection Validation', () => {
  it('accepts valid structured detection records and rejects out-of-range boxes/confidence', () => {
    const valid = validateDetectionRecord({
      id: 'det-test-1',
      mediaId: 'media-01',
      objectClass: 'stranded_person',
      label: 'Person on roof',
      confidence: 0.89,
      bbox: { x: 0.2, y: 0.3, width: 0.15, height: 0.2 },
      timestamp: '2026-12-01T08:14:22Z',
      sourceInfo: 'UAS-01',
      zoneId: 'zone-a',
    });
    expect(valid.success).toBe(true);

    const invalidConf = validateDetectionRecord({
      id: 'det-bad',
      mediaId: 'media-01',
      objectClass: 'stranded_person',
      label: 'Invalid',
      confidence: 1.4,
      bbox: { x: 0.2, y: 0.3, width: 0.15, height: 0.2 },
      timestamp: '2026-12-01T08:14:22Z',
      sourceInfo: 'UAS-01',
      zoneId: 'zone-a',
    });
    expect(invalidConf.success).toBe(false);
  });
});

describe('RescueLens Priority Evidence Engine & Agent Pipeline', () => {
  it('executes the 7-stage pipeline on the illustrative flood mission and flags high-impact uncertain signals', async () => {
    const staged = createIllustrativeSampleMission(false);
    expect(staged.priorities).toHaveLength(0);

    const completed = await executeAssessmentPipeline(staged);
    expect(completed.status).toBe('completed');
    expect(completed.pipelineSteps.every((s) => s.status === 'completed')).toBe(true);
    expect(completed.detections.length).toBeGreaterThanOrEqual(6);
    expect(completed.priorities.length).toBeGreaterThanOrEqual(4);

    // Cedar Underpass has low detection confidence (51%) + degraded HDOP -> must be flagged, not ignored
    const cedar = completed.priorities.find(
      (p) => p.zoneId === 'zone-cedar-underpass'
    );
    expect(cedar).toBeDefined();
    expect(cedar!.highImpactUncertainFlag).toBe(true);
    expect(cedar!.category).toBe('urgent_verification');
    expect(cedar!.potentialImpactScore).toBeGreaterThan(
      cedar!.evidenceConfidenceScore
    );
  });

  it('recomputes priorities and explains rank shifts when Priority Shift scenario changes', () => {
    const baseline = createIllustrativeSampleMission(true);
    const medicalSurge = applyPriorityShiftScenario(baseline, 'medical_surge');

    expect(medicalSurge.activeScenario).toBe('medical_surge');
    const clinicBase = baseline.priorities.find(
      (p) => p.zoneId === 'zone-westbank-clinic'
    )!;
    const clinicSurge = medicalSurge.priorities.find(
      (p) => p.zoneId === 'zone-westbank-clinic'
    )!;

    expect(clinicSurge.potentialImpactScore).toBeGreaterThan(
      clinicBase.potentialImpactScore
    );
    expect(clinicSurge.rank).toBeLessThanOrEqual(clinicBase.rank);
    expect(clinicSurge.scoreBreakdown.scenarioAdjustment).toBe(20);
  });

  it('handles empty mission gracefully by halting at data_ingestion with explicit error', async () => {
    const empty = createIllustrativeSampleMission(false);
    empty.media = [];
    const result = await executeAssessmentPipeline(empty);
    expect(result.status).toBe('error');
    expect(result.pipelineSteps[0].status).toBe('error');
    expect(result.priorities).toHaveLength(0);
    expect(summarizeGeoreferencing(result.detections).unavailableCount).toBe(0);
  });
});

describe('RescueLens CSV & GeoJSON Exports', () => {
  it('neutralizes CSV formula injection and escapes commas/quotes safely', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('+1234')).toBe("'+1234");
    expect(escapeCsvCell('Zone A, North')).toBe('"Zone A, North"');

    const mission = createIllustrativeSampleMission(true);
    const csv = missionToCsv(mission);
    const lines = csv.split('\r\n');
    expect(lines.length).toBe(mission.priorities.length + 1);
    expect(lines[0]).toContain('potential_impact_score');
    expect(lines[0]).toContain('evidence_confidence_score');
  });

  it('produces valid GeoJSON FeatureCollection with [lon, lat] order and omits un-georeferenced detections', () => {
    const mission = createIllustrativeSampleMission(true);
    // Inject one detection without valid coordinates
    mission.detections.push({
      ...mission.detections[0],
      id: 'det-no-coords',
      location: null,
    });

    const geojson = missionToGeoJson(mission);
    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.metadata.omittedUngeoreferencedDetections).toBe(1);

    const pointFeatures = geojson.features.filter(
      (f) => f.geometry.type === 'Point' && f.properties.featureKind === 'detection'
    );
    expect(pointFeatures.length).toBe(mission.detections.length - 1);
    const firstCoords = (pointFeatures[0].geometry as { coordinates: [number, number] })
      .coordinates;
    // Longitude ~ -93.26, Latitude ~ 44.98
    expect(firstCoords[0]).toBeLessThan(0);
    expect(firstCoords[1]).toBeGreaterThan(40);
  });
});
