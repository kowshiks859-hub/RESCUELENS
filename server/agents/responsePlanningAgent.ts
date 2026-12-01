import type {
  PriorityItem,
  ResponseOption,
  SampleResource,
  ZoneFeature,
} from '../../shared/types.js';

/**
 * Response Planning Agent
 * Pairs prioritized zones with illustrative sample resources while respecting
 * access constraints and listing explicit assumptions + verification prerequisites.
 * Never invents live personnel, vehicles, or operational availability.
 */
export function generateResponseOptions(
  priorities: PriorityItem[],
  resources: SampleResource[],
  zones: ZoneFeature[]
): ResponseOption[] {
  return priorities.map((pri) => {
    const zone = zones.find((z) => z.id === pri.zoneId);
    const constraint = (zone?.accessConstraint ?? pri.accessibilityConsiderations).toLowerCase();

    const recommendedUnitTypes: SampleResource['unitType'][] = [];
    let resourceCategory: ResponseOption['resourceCategory'] = 'rescue_support';
    let estimatedNeedLabel = '1 UAS recon pass + verification check (subject to field review)';

    if (pri.category === 'urgent_verification') {
      recommendedUnitTypes.push('heavy_drone');
      resourceCategory = 'rescue_support';
      estimatedNeedLabel = '1 EO/IR recon pass before dispatch commitment';
    }
    if (
      constraint.includes('boat') ||
      constraint.includes('submerged') ||
      pri.whatObserved.toLowerCase().includes('stranded')
    ) {
      recommendedUnitTypes.push('swift_water_boat', 'heavy_drone');
      resourceCategory = 'rescue_support';
      estimatedNeedLabel = '1 shallow-draft rescue craft + visual overwatch (verify occupant count)';
    } else if (pri.category === 'critical_infrastructure') {
      recommendedUnitTypes.push('medical_triage', 'engineering_clearance');
      resourceCategory = 'medical_support';
      estimatedNeedLabel = '1 mobile triage/power support check + approach clearance';
    } else if (pri.category === 'access_corridor') {
      recommendedUnitTypes.push('engineering_clearance', 'heavy_drone');
      resourceCategory = 'transport';
      estimatedNeedLabel = '1 structural/corridor engineering assessment team';
    } else {
      recommendedUnitTypes.push('heavy_drone', 'comms_relay');
      resourceCategory = 'communication_support';
      estimatedNeedLabel = 'Periodic perimeter monitoring + radio relay check';
    }

    const matchingAssets = resources
      .filter((r) => recommendedUnitTypes.includes(r.unitType))
      .map((r) => `${r.name} (${r.baseLocationName})`);

    const routeNotes =
      matchingAssets.length > 0
        ? `Candidate illustrative units: ${matchingAssets.join(', ')}. Access note: ${pri.accessibilityConsiderations}`
        : `No matching sample unit staged; request mutual-aid support after verifying access. Access note: ${pri.accessibilityConsiderations}`;

    const recommendationReason = `Priority #${pri.rank} (${pri.category.replace(
      /_/g,
      ' '
    )}, Impact ${pri.potentialImpactScore}/100, Confidence ${
      pri.evidenceConfidenceScore
    }%): ${pri.whatObserved}. ${
      pri.highImpactUncertainFlag
        ? 'Incomplete/uncertain visual signal — verification requested before committing heavy assets.'
        : 'Grounded in observed zone evidence and corridor constraints.'
    }`;

    return {
      id: `resp-${pri.zoneId}`,
      priorityId: pri.id,
      zoneId: pri.zoneId,
      title:
        pri.category === 'urgent_verification'
          ? `Verify & Stage Recon for ${pri.zoneName}`
          : `Response Option for ${pri.zoneName}`,
      resourceCategory,
      estimatedNeedLabel,
      recommendationReason,
      reviewStatus: 'pending_review',
      humanNotes: '',
      recommendedUnitTypes: Array.from(new Set(recommendedUnitTypes)),
      routeNotes,
      assumptions: [
        'Resource availability reflects illustrative prototype staging only — not live dispatch inventory.',
        'Estimated transit corridors assume no unmapped secondary embankment failures.',
      ],
      verificationPrerequisites: pri.whatToVerify,
      isIllustrativeSample: pri.isIllustrativeSample,
    };
  });
}
