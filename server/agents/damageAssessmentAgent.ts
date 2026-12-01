import type { DamageAssessment, Detection, DisasterType } from '../../shared/types.js';

/**
 * Damage Assessment Agent
 * Interprets visible damage indicators from structured detections,
 * labels uncertainty explicitly, and prevents unsupported damage claims.
 */
export function assessDamageForDetection(
  detection: Detection,
  disasterType: DisasterType
): DamageAssessment {
  // Preserve rich illustrative damage assessments if already explicitly authored
  if (detection.damageAssessment && detection.damageAssessment.indicators.length > 0) {
    return detection.damageAssessment;
  }

  const conf = detection.confidence;
  const lowConf = conf < 0.65;

  switch (detection.objectClass) {
    case 'damaged_bridge':
      return {
        severity: lowConf ? 'uncertain' : 'severe',
        indicators: [
          'Visible structural deck discontinuity / abutment scour pattern',
          `Context: ${disasterType} corridor obstruction`,
        ],
        uncertaintyNote: lowConf
          ? 'Low detection confidence; debris shadowing may mimic deck failure.'
          : 'Subsurface pier scour cannot be observed from aerial RGB imagery alone.',
        claimGuard:
          'Load-bearing capacity cannot be certified visually; requires structural engineer inspection before heavy vehicle transit.',
      };
    case 'stranded_person':
    case 'rooftop_shelter_signal':
      return {
        severity: 'severe',
        indicators: [
          'Elevated occupant / distress posture above inundated ground plane',
          'Surrounding water or debris isolation footprint',
        ],
        uncertaintyNote:
          'Aerial angle cannot determine medical acuity, exact headcount indoors, or water rise rate.',
        claimGuard:
          'Do not assume total occupant count equals visible figures; treat as minimum observed count.',
      };
    case 'flooded_structure':
      return {
        severity: lowConf ? 'uncertain' : 'moderate',
        indicators: [
          'Standing water perimeter against exterior walls / foundation',
          'Access driveway submerged',
        ],
        uncertaintyNote:
          'Interior water depth, electrical hazards, and occupancy cannot be confirmed from exterior roof/wall views.',
        claimGuard:
          'Exterior inundation does not confirm structural collapse or interior occupancy status.',
      };
    case 'submerged_vehicle':
      return {
        severity: 'moderate',
        indicators: [
          'Vehicle roofline/hood partially submerged in flood channel or roadway',
        ],
        uncertaintyNote:
          'Cannot visually determine whether vehicle is occupied or previously abandoned.',
        claimGuard:
          'Treat as potential entrapment until swift-water visual clearance confirms empty cabin.',
      };
    case 'blocked_road':
    case 'debris_obstruction':
      return {
        severity: 'moderate',
        indicators: [
          'Surface debris / water over roadway centerline blocking standard vehicle transit',
        ],
        uncertaintyNote:
          'Roadbed washout depth beneath standing water is unobservable in optical imagery.',
        claimGuard:
          'Road passability for high-clearance or tracked assets remains unverified.',
      };
    case 'critical_facility':
      return {
        severity: lowConf ? 'uncertain' : 'minor',
        indicators: [
          'Perimeter approach road encroachment near critical facility compound',
        ],
        uncertaintyNote:
          'Backup generator fuel, internal power status, and patient capacity cannot be read from exterior imagery.',
        claimGuard:
          'Facility operational status must be confirmed via direct radio/comms check.',
      };
    default:
      return {
        severity: 'uncertain',
        indicators: ['Visual anomaly flagged for analyst review'],
        uncertaintyNote: 'Insufficient visual indicators for automated severity classification.',
        claimGuard: 'Requires human analyst confirmation.',
      };
  }
}
