import type {
  Detection,
  DisasterType,
  PriorityCategory,
  PriorityItem,
  ScenarioDefinition,
  ScenarioFactorId,
  VerificationStatus,
  ZoneFeature,
} from '../../shared/types.js';
import type { SpatialRelationship } from './spatialReasoningAgent.js';

export const SCENARIO_DEFINITIONS: ScenarioDefinition[] = [
  {
    id: 'baseline',
    label: 'Baseline Assessment',
    shortLabel: 'Baseline',
    description: 'Initial evidence-weighted assessment from available imagery and GIS overlays.',
    assumptionNote: 'Assumes current observed water levels and unconfirmed road statuses remain steady.',
  },
  {
    id: 'rising_floodwaters',
    label: 'Rising Floodwaters (+1.2m Surge)',
    shortLabel: 'Rising Water +1.2m',
    description: 'Models rapid upstream gauge rise increasing inundation depth in low-lying residential and vehicle zones.',
    assumptionNote: 'Simulated +1.2m stage increase boosts hazard escalation for ground-level structures and stranded vehicles.',
  },
  {
    id: 'bridge_compromised',
    label: 'Main Bridge Structural Closure',
    shortLabel: 'Bridge Closure',
    description: 'Assumes Northspan Truss Bridge is closed to all wheeled emergency traffic following engineering hold.',
    assumptionNote: 'Elevates access-corridor isolation penalties for west-bank clinics and northern residential sectors.',
  },
  {
    id: 'medical_surge',
    label: 'Medical Facility Surge & Power Risk',
    shortLabel: 'Medical Surge',
    description: 'Prioritizes hospital/clinic approach corridors and backup power vulnerabilities during triage surge.',
    assumptionNote: 'Weights critical medical facilities and ambulance access roads higher in composite impact.',
  },
  {
    id: 'nightfall_visibility',
    label: 'Nightfall / Low-Visibility Window',
    shortLabel: 'Nightfall Window',
    description: 'Reflects impending loss of optical daylight, penalizing unverified low-confidence signals that require immediate visual confirmation.',
    assumptionNote: 'Elevates urgent verification priority before optical drone visibility drops to zero.',
  },
];

interface ZoneGroup {
  zoneId: string;
  zoneName: string;
  zone: ZoneFeature | undefined;
  detections: Detection[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function computeZoneConfidence(detections: Detection[]): {
  score: number;
  label: 'High' | 'Moderate' | 'Low / Uncertain';
  factors: string[];
} {
  if (detections.length === 0) {
    return {
      score: 0,
      label: 'Low / Uncertain',
      factors: ['No visual detections linked to this zone'],
    };
  }

  const avgDetConf =
    detections.reduce((sum, d) => sum + d.confidence, 0) / detections.length;
  let score = avgDetConf * 100;
  const factors: string[] = [];

  const hasUnavailableLoc = detections.some((d) => !d.location);
  const hasLowQualityLoc = detections.some(
    (d) => d.location?.quality === 'low_unvalidated'
  );
  const hasUncertainDamage = detections.some(
    (d) => d.damageAssessment.severity === 'uncertain'
  );
  const hasUnvalidatedLoc = detections.some((d) => d.location && !d.location.validated);

  if (hasUnavailableLoc) {
    score -= 22;
    factors.push('Geolocation unavailable for one or more detections (-22 pts)');
  } else if (hasLowQualityLoc) {
    score -= 14;
    factors.push('Low-precision unvalidated georeferencing (-14 pts)');
  } else if (hasUnvalidatedLoc) {
    score -= 6;
    factors.push('Coordinates unvalidated against ground control points (-6 pts)');
  }

  if (hasUncertainDamage) {
    score -= 16;
    factors.push('Visual occlusion / ambiguous structural damage severity (-16 pts)');
  }

  if (avgDetConf < 0.65) {
    factors.push(
      `Moderate/low visual detector confidence (${Math.round(avgDetConf * 100)}%)`
    );
  }

  // Append concrete uncertainty notes from detections
  for (const d of detections) {
    if (d.damageAssessment.uncertaintyNote && factors.length < 4) {
      factors.push(d.damageAssessment.uncertaintyNote);
    }
  }

  const finalScore = clamp(score, 12, 96);
  const label: 'High' | 'Moderate' | 'Low / Uncertain' =
    finalScore >= 75 ? 'High' : finalScore >= 55 ? 'Moderate' : 'Low / Uncertain';

  return { score: finalScore, label, factors };
}

function computeBaseImpactDimensions(
  group: ZoneGroup,
  spatialMap: Map<string, SpatialRelationship>
): {
  lifeSafety: number;
  infrastructureCriticality: number;
  hazardEscalation: number;
  accessIsolation: number;
} {
  let lifeSafety = 8;
  let infrastructureCriticality = 5;
  let hazardEscalation = 8;
  let accessIsolation = 4;

  for (const d of group.detections) {
    switch (d.objectClass) {
      case 'stranded_person':
      case 'rooftop_shelter_signal':
        lifeSafety = Math.max(lifeSafety, 38);
        hazardEscalation = Math.max(hazardEscalation, 16);
        break;
      case 'submerged_vehicle':
        lifeSafety = Math.max(lifeSafety, 29);
        hazardEscalation = Math.max(hazardEscalation, 15);
        break;
      case 'flooded_structure':
        lifeSafety = Math.max(lifeSafety, 24);
        hazardEscalation = Math.max(hazardEscalation, 14);
        break;
      case 'critical_facility':
        infrastructureCriticality = Math.max(infrastructureCriticality, 24);
        lifeSafety = Math.max(lifeSafety, 20);
        break;
      case 'damaged_bridge':
        infrastructureCriticality = Math.max(infrastructureCriticality, 22);
        accessIsolation = Math.max(accessIsolation, 14);
        hazardEscalation = Math.max(hazardEscalation, 15);
        break;
      case 'blocked_road':
      case 'debris_obstruction':
        infrastructureCriticality = Math.max(infrastructureCriticality, 14);
        accessIsolation = Math.max(accessIsolation, 12);
        break;
    }

    const rel = spatialMap.get(d.id);
    if (rel?.accessIsolationLevel === 'high') {
      accessIsolation = Math.max(accessIsolation, 14);
    } else if (rel?.accessIsolationLevel === 'moderate') {
      accessIsolation = Math.max(accessIsolation, 9);
    }
  }

  return {
    lifeSafety: clamp(lifeSafety, 0, 40),
    infrastructureCriticality: clamp(infrastructureCriticality, 0, 25),
    hazardEscalation: clamp(hazardEscalation, 0, 20),
    accessIsolation: clamp(accessIsolation, 0, 15),
  };
}

function computeScenarioAdjustment(
  group: ZoneGroup,
  scenario: ScenarioFactorId,
  confidenceScore: number
): { delta: number; reason: string } {
  const classes = new Set(group.detections.map((d) => d.objectClass));
  const zoneText = `${group.zoneName} ${group.zone?.status ?? ''} ${group.zone?.accessConstraint ?? ''}`.toLowerCase();

  switch (scenario) {
    case 'baseline':
      return {
        delta: 0,
        reason: 'Baseline weighting: no external escalation factors applied.',
      };

    case 'rising_floodwaters': {
      if (classes.has('submerged_vehicle') || classes.has('flooded_structure') || classes.has('stranded_person')) {
        return {
          delta: 16,
          reason: '+16 pts: +1.2m water stage forecast sharply increases inundation/entrapment risk for low-lying structures and vehicles.',
        };
      }
      if (classes.has('damaged_bridge')) {
        return {
          delta: 8,
          reason: '+8 pts: Higher flow velocity accelerates abutment scour risk.',
        };
      }
      return {
        delta: 2,
        reason: '+2 pts: Minor basin-wide water elevation exposure.',
      };
    }

    case 'bridge_compromised': {
      if (classes.has('damaged_bridge')) {
        return {
          delta: 15,
          reason: '+15 pts: Bridge closure forces full rerouting of heavy response units across basin.',
        };
      }
      if (zoneText.includes('west') || zoneText.includes('clinic') || zoneText.includes('north') || classes.has('critical_facility')) {
        return {
          delta: 14,
          reason: '+14 pts: Zone depends on Northspan Bridge corridor; closure isolates wheeled ground access.',
        };
      }
      return {
        delta: -3,
        reason: '-3 pts: Accessible from east-bank staging without bridge crossing.',
      };
    }

    case 'medical_surge': {
      if (classes.has('critical_facility') || zoneText.includes('clinic') || zoneText.includes('medical') || zoneText.includes('hospital')) {
        return {
          delta: 20,
          reason: '+20 pts: Medical triage surge places urgent demand on clinic perimeter access and power continuity.',
        };
      }
      if (classes.has('blocked_road')) {
        return {
          delta: 10,
          reason: '+10 pts: Road blockage impedes ambulance and supply throughput to medical site.',
        };
      }
      return {
        delta: 0,
        reason: '0 pts: No direct medical facility dependency identified.',
      };
    }

    case 'nightfall_visibility': {
      if (confidenceScore < 65) {
        return {
          delta: 18,
          reason: '+18 pts: Low-confidence/uncertain signal must be visually verified before optical daylight window closes.',
        };
      }
      if (classes.has('stranded_person') || classes.has('rooftop_shelter_signal')) {
        return {
          delta: 12,
          reason: '+12 pts: Stranded individuals require extraction or beacon confirmation prior to nightfall.',
        };
      }
      return {
        delta: 2,
        reason: '+2 pts: Standard nightfall operational caution.',
      };
    }
  }
}

function determineCategory(
  group: ZoneGroup,
  impact: number,
  confidence: number,
  highImpactUncertain: boolean
): PriorityCategory {
  const classes = new Set(group.detections.map((d) => d.objectClass));
  if (highImpactUncertain) {
    return 'urgent_verification';
  }
  if ((classes.has('stranded_person') || classes.has('rooftop_shelter_signal')) && impact >= 70) {
    return 'immediate_life_safety';
  }
  if (classes.has('critical_facility') && impact >= 55) {
    return 'critical_infrastructure';
  }
  if (classes.has('damaged_bridge') || classes.has('blocked_road')) {
    return 'access_corridor';
  }
  if (impact >= 72 && confidence >= 60) {
    return 'immediate_life_safety';
  }
  return 'monitor';
}

function buildSuggestedResponse(category: PriorityCategory, group: ZoneGroup): string {
  const classes = new Set(group.detections.map((d) => d.objectClass));
  if (category === 'urgent_verification') {
    return 'Dispatch low-altitude optical/thermal UAS reconnaissance pass or spotter check to confirm occupancy/hazard state before committing heavy extraction units.';
  }
  if (classes.has('stranded_person') || classes.has('rooftop_shelter_signal')) {
    return 'Deploy Swift-Water Rescue Boat team via nearest navigable water entry; maintain UAS visual overwatch during extraction.';
  }
  if (classes.has('critical_facility')) {
    return 'Establish radio comms with clinic lead, clear eastern approach debris, and stage mobile triage/generator fuel support.';
  }
  if (classes.has('damaged_bridge')) {
    return 'Enforce immediate load-weight exclusion bar and assign structural engineering assessment prior to heavy vehicle transit.';
  }
  if (classes.has('submerged_vehicle')) {
    return 'Assign swift-water clearance sweep to verify empty vs. occupied vehicle cabin and mark hazard buoy.';
  }
  return 'Monitor perimeter water line via periodic drone sweep and update road-closure GIS overlay.';
}

/**
 * Priority Evidence Engine
 * Deterministic, transparent ranking engine that converts detections + spatial context
 * into explainable priorities, keeping Potential Impact and Evidence Confidence separate.
 */
export function buildPriorities(
  detections: Detection[],
  zones: ZoneFeature[],
  spatialMap: Map<string, SpatialRelationship>,
  scenario: ScenarioFactorId,
  disasterType: DisasterType,
  previousPriorities: PriorityItem[] = []
): PriorityItem[] {
  if (detections.length === 0) {
    return [];
  }

  const prevRankByZone = new Map<string, number>();
  const prevVerificationByZone = new Map<string, VerificationStatus>();
  for (const p of previousPriorities) {
    prevRankByZone.set(p.zoneId, p.rank);
    prevVerificationByZone.set(p.zoneId, p.verificationStatus);
  }

  // Group detections by zoneId so each geographic zone receives a unified, traceable priority item
  const groupsMap = new Map<string, ZoneGroup>();
  for (const d of detections) {
    const zone = zones.find((z) => z.id === d.zoneId);
    const zoneKey = d.zoneId || `unmapped_${d.id}`;
    const existing = groupsMap.get(zoneKey);
    if (existing) {
      existing.detections.push(d);
    } else {
      groupsMap.set(zoneKey, {
        zoneId: zoneKey,
        zoneName: zone ? zone.name : `Unmapped Sector (${d.label})`,
        zone,
        detections: [d],
      });
    }
  }

  const rawItems: Omit<PriorityItem, 'rank' | 'previousRank' | 'rankDelta'>[] = [];

  for (const group of groupsMap.values()) {
    const conf = computeZoneConfidence(group.detections);
    const dims = computeBaseImpactDimensions(group, spatialMap);
    const scenarioAdj = computeScenarioAdjustment(group, scenario, conf.score);

    const potentialImpactScore = clamp(
      dims.lifeSafety +
        dims.infrastructureCriticality +
        dims.hazardEscalation +
        dims.accessIsolation +
        scenarioAdj.delta,
      10,
      100
    );

    const highImpactUncertainFlag = potentialImpactScore >= 62 && conf.score < 62;

    // Composite priority intentionally gives strong weight to potential impact so
    // high-impact uncertain signals stay visible near the top for verification!
    const uncertaintyVerificationBoost = highImpactUncertainFlag ? 6 : 0;
    const compositePriorityScore = clamp(
      potentialImpactScore * 0.78 + conf.score * 0.22 + uncertaintyVerificationBoost,
      10,
      100
    );

    const category = determineCategory(
      group,
      potentialImpactScore,
      conf.score,
      highImpactUncertainFlag
    );

    const primaryDet = [...group.detections].sort((a, b) => b.confidence - a.confidence)[0];
    const primarySpatial = spatialMap.get(primaryDet.id);

    const whatObserved = group.detections
      .map((d) => `${d.label} (${Math.round(d.confidence * 100)}% visual conf.)`)
      .join('; ');

    const whereObserved = primaryDet.location
      ? `${group.zoneName} — ${primaryDet.location.lat.toFixed(5)}, ${primaryDet.location.lon.toFixed(5)} (${primaryDet.location.provenance.replace('_', ' ')})`
      : `${group.zoneName} — Coordinates unavailable (missing GNSS/camera metadata)`;

    const supportingEvidence = group.detections.map(
      (d) =>
        `[${d.id}] ${d.sourceInfo} @ ${new Date(d.timestamp).toISOString().slice(11, 19)} UTC — ${d.damageAssessment.indicators.join('; ')}`
    );

    const whatToVerify = Array.from(
      new Set([
        ...group.detections.map((d) => d.damageAssessment.claimGuard),
        ...(primaryDet.location && !primaryDet.location.validated
          ? ['Confirm field GPS coordinates against 10m positional tolerance.']
          : ['Acquire valid GNSS / ground-control coordinates before dispatching assets.']),
      ])
    );

    const prevStatus = prevVerificationByZone.get(group.zoneId);
    const verificationStatus: VerificationStatus =
      prevStatus ?? (highImpactUncertainFlag || conf.score < 65 ? 'needs_verification' : 'unverified');

    const whyParts = [
      `Impact drivers: Life Safety ${dims.lifeSafety}/40, Critical Infrastructure ${dims.infrastructureCriticality}/25, Hazard Escalation ${dims.hazardEscalation}/20, Access Isolation ${dims.accessIsolation}/15.`,
    ];
    if (scenarioAdj.delta !== 0) {
      whyParts.push(`Scenario (${scenario.replace('_', ' ')}): ${scenarioAdj.reason}`);
    }
    if (highImpactUncertainFlag) {
      whyParts.push(
        'Flagged as High-Impact / Uncertain Signal: kept high in queue for immediate verification rather than suppressed.'
      );
    }

    rawItems.push({
      id: `pri-${group.zoneId}`,
      category,
      zoneId: group.zoneId,
      zoneName: group.zoneName,
      whatObserved: `${disasterType.toUpperCase()} observation: ${whatObserved}`,
      whereObserved,
      supportingEvidence,
      confidenceAndUncertainty: {
        evidenceConfidence: conf.score,
        confidenceLabel: conf.label,
        uncertaintyFactors: conf.factors,
      },
      whyItMatters: whyParts.join(' '),
      whatToVerify,
      suggestedResponse: buildSuggestedResponse(category, group),
      potentialImpactScore,
      evidenceConfidenceScore: conf.score,
      compositePriorityScore,
      highImpactUncertainFlag,
      scoreBreakdown: {
        lifeSafety: dims.lifeSafety,
        infrastructureCriticality: dims.infrastructureCriticality,
        hazardEscalation: dims.hazardEscalation,
        accessIsolation: dims.accessIsolation,
        scenarioAdjustment: scenarioAdj.delta,
        scenarioDeltaReason: scenarioAdj.reason,
      },
      detectionIds: group.detections.map((d) => d.id),
      spatialContextSummary:
        primarySpatial?.spatialSummary ?? 'No spatial context available.',
      accessibilityConsiderations:
        group.zone?.accessConstraint ??
        'Access conditions unverified; confirm passability prior to deployment.',
      verificationStatus,
      location: primaryDet.location,
      isIllustrativeSample: group.detections.every((d) => d.isIllustrativeSample),
    });
  }

  // Deterministic sort: compositePriorityScore desc, then potentialImpactScore desc, then zoneId asc
  rawItems.sort((a, b) => {
    if (b.compositePriorityScore !== a.compositePriorityScore) {
      return b.compositePriorityScore - a.compositePriorityScore;
    }
    if (b.potentialImpactScore !== a.potentialImpactScore) {
      return b.potentialImpactScore - a.potentialImpactScore;
    }
    return a.zoneId.localeCompare(b.zoneId);
  });

  return rawItems.map((item, idx) => {
    const rank = idx + 1;
    const previousRank = prevRankByZone.get(item.zoneId) ?? null;
    const rankDelta = previousRank !== null ? previousRank - rank : 0;
    return {
      ...item,
      rank,
      previousRank,
      rankDelta,
    };
  });
}
