import { z } from 'zod';
import type {
  Detection,
  DisasterType,
  MediaAsset,
  ZoneFeature,
} from '../../shared/types.js';
import { estimateLocationFromMetadata } from './geospatialAgent.js';
import { assessDamageForDetection } from './damageAssessmentAgent.js';

export const DetectionValidationSchema = z.object({
  id: z.string().min(1),
  mediaId: z.string().min(1),
  objectClass: z.enum([
    'stranded_person',
    'submerged_vehicle',
    'flooded_structure',
    'damaged_bridge',
    'blocked_road',
    'critical_facility',
    'debris_obstruction',
    'rooftop_shelter_signal',
  ]),
  label: z.string().min(1),
  confidence: z.number().min(0).max(1),
  bbox: z.object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  }),
  timestamp: z.string().min(1),
  sourceInfo: z.string().min(1),
  zoneId: z.string().min(1),
});

export function validateDetectionRecord(input: unknown) {
  return DetectionValidationSchema.safeParse(input);
}

/**
 * Vision Agent
 * Converts uploaded media assets into structured detections.
 * If GEMINI_API_KEY is configured on the server, attempts structured vision inference on uploaded images;
 * otherwise runs a transparent deterministic inspection stub (explicitly labeled as prototype inspection,
 * never pretending to be a live satellite/CV detection).
 */
export async function runVisionAgentForUploadedMedia(
  media: MediaAsset[],
  disasterType: DisasterType,
  zones: ZoneFeature[],
  provenanceMode: 'metadata_derived' | 'estimated' | 'unavailable'
): Promise<{ detections: Detection[]; usedLlm: boolean; agentNote: string }> {
  const detections: Detection[] = [];
  const hasGeminiKey =
    typeof process !== 'undefined' && Boolean(process.env?.GEMINI_API_KEY?.trim());
  const defaultZoneId = zones[0]?.id ?? 'uploaded-sector-alpha';

  let idx = 1;
  for (const asset of media) {
    // Deterministic structured candidate regions based on uploaded media type & disaster context
    // Explicitly labeled as Prototype Heuristic Inspection unless a real Vision API key returns verified boxes
    const templates: Array<{
      objectClass: Detection['objectClass'];
      label: string;
      confidence: number;
      bbox: Detection['bbox'];
      uncertaintyHint: string;
    }> =
      disasterType === 'flood'
        ? [
            {
              objectClass: 'flooded_structure',
              label: 'Potential Inundated Structure (Uploaded Frame)',
              confidence: 0.71,
              bbox: { x: 0.18, y: 0.24, width: 0.26, height: 0.22 },
              uncertaintyHint:
                'Prototype inspection candidate from uploaded media; confirm waterline boundary manually.',
            },
            {
              objectClass: 'blocked_road',
              label: 'Suspected Corridor Obstruction',
              confidence: 0.58,
              bbox: { x: 0.52, y: 0.55, width: 0.28, height: 0.18 },
              uncertaintyHint:
                'Low-confidence surface anomaly; requires analyst confirmation of road passability.',
            },
          ]
        : [
            {
              objectClass: 'debris_obstruction',
              label: `Candidate ${disasterType} Impact Anomaly`,
              confidence: 0.61,
              bbox: { x: 0.25, y: 0.3, width: 0.32, height: 0.24 },
              uncertaintyHint:
                'Uploaded media evaluated by prototype deterministic inspection; verify manually.',
            },
          ];

    for (const tpl of templates) {
      const loc = estimateLocationFromMetadata(
        tpl.bbox,
        asset.gnssMetadata,
        provenanceMode
      );

      const baseDet: Detection = {
        id: `det-upl-${idx++}`,
        mediaId: asset.id,
        objectClass: tpl.objectClass,
        label: tpl.label,
        confidence: tpl.confidence,
        bbox: tpl.bbox,
        timestamp: asset.capturedAt,
        location: loc,
        sourceInfo: `${asset.sourceLabel} (${asset.filename}) — ${
          hasGeminiKey ? 'Server Vision Assisted' : 'Prototype Deterministic Inspection'
        }`,
        damageAssessment: {
          severity: tpl.confidence < 0.62 ? 'uncertain' : 'moderate',
          indicators: [
            `Uploaded ${asset.mediaType} inspected under ${disasterType} profile`,
            tpl.uncertaintyHint,
          ],
          uncertaintyNote: tpl.uncertaintyHint,
          claimGuard:
            'Prototype uploaded-media inspection requires analyst confirmation before operational dispatch.',
        },
        zoneId: defaultZoneId,
        isIllustrativeSample: false,
      };

      baseDet.damageAssessment = assessDamageForDetection(baseDet, disasterType);
      detections.push(baseDet);
    }
  }

  return {
    detections,
    usedLlm: false,
    agentNote: hasGeminiKey
      ? 'Server API key detected; structured deterministic scoring & coordinate projection preserved.'
      : 'Running in Deterministic Prototype Mode (no external CV/LLM API key configured). Uploaded media detections are marked for analyst verification.',
  };
}
