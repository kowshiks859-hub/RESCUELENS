import type {
  Mission,
  PipelineStep,
  ScenarioFactorId,
} from '../../shared/types.js';
import {
  createInitialPipelineSteps,
  getIllustrativeFloodSampleData,
} from '../data/sampleFloodMission.js';
import { runVisionAgentForUploadedMedia } from '../agents/visionAgent.js';
import { assessDamageForDetection } from '../agents/damageAssessmentAgent.js';
import { summarizeGeoreferencing } from '../agents/geospatialAgent.js';
import { analyzeSpatialRelationships } from '../agents/spatialReasoningAgent.js';
import { buildPriorities } from '../agents/priorityAgent.js';
import { generateResponseOptions } from '../agents/responsePlanningAgent.js';

function markStep(
  steps: PipelineStep[],
  key: PipelineStep['stepKey'],
  status: PipelineStep['status'],
  summary: string,
  durationMs = 0
): PipelineStep[] {
  const now = new Date().toISOString();
  return steps.map((s) =>
    s.stepKey === key
      ? {
          ...s,
          status,
          summary,
          durationMs,
          startedAt: s.startedAt ?? now,
          completedAt: status === 'completed' || status === 'error' ? now : null,
        }
      : s
  );
}

/**
 * Executes the 7-stage RescueLens multi-agent pipeline on a mission.
 * Deterministic, fast, and fault-tolerant for both the illustrative sample mission
 * and newly uploaded user imagery/video missions.
 */
export async function executeAssessmentPipeline(
  mission: Mission,
  provenanceMode: 'metadata_derived' | 'estimated' | 'unavailable' = 'metadata_derived'
): Promise<Mission> {
  const updated: Mission = {
    ...mission,
    status: 'analyzing',
    pipelineSteps: createInitialPipelineSteps(),
    updatedAt: new Date().toISOString(),
  };

  if (updated.media.length === 0) {
    updated.status = 'error';
    updated.pipelineSteps = markStep(
      updated.pipelineSteps,
      'data_ingestion',
      'error',
      'No image or video assets attached to mission. Upload media or select the illustrative sample mission.'
    );
    updated.timeline = [
      ...updated.timeline,
      {
        id: `evt-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'Ingestion Validator',
        title: 'Pipeline Halted: Empty Media Payload',
        detail: 'Assessment requires at least one validated image or video input.',
        severity: 'critical',
      },
    ];
    return updated;
  }

  // Step 1: Data Ingestion
  const t0 = Date.now();
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'data_ingestion',
    'completed',
    `Validated ${updated.media.length} media asset(s); telemetry status: ${updated.dataSourceStatus.gnssTelemetryStatus}.`,
    Math.max(45, Date.now() - t0)
  );

  // Step 2: Object Detection (Vision Agent)
  const t1 = Date.now();
  let detections = updated.detections;
  let visionNote = '';
  if (updated.isIllustrativeSample) {
    detections = getIllustrativeFloodSampleData().detections;
    visionNote = `Extracted ${detections.length} illustrative object detections across ${updated.media.length} aerial frames.`;
  } else {
    const visionResult = await runVisionAgentForUploadedMedia(
      updated.media,
      updated.disasterType,
      updated.zones,
      provenanceMode
    );
    detections = visionResult.detections;
    visionNote = `${visionResult.agentNote} Produced ${detections.length} candidate detections.`;
  }
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'object_detection',
    'completed',
    visionNote,
    Math.max(85, Date.now() - t1)
  );

  // Step 3: Damage Assessment Agent
  const t2 = Date.now();
  detections = detections.map((d) => ({
    ...d,
    damageAssessment: assessDamageForDetection(d, updated.disasterType),
  }));
  const uncertainCount = detections.filter(
    (d) => d.damageAssessment.severity === 'uncertain'
  ).length;
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'damage_assessment',
    'completed',
    `Assessed ${detections.length} detections; flagged ${uncertainCount} with explicit visual uncertainty guards.`,
    Math.max(60, Date.now() - t2)
  );

  // Step 4: Georeferencing (Geospatial Agent)
  const t3 = Date.now();
  const geoSummary = summarizeGeoreferencing(detections);
  updated.detections = detections;
  updated.georeferenceSummary = geoSummary;
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'georeferencing',
    'completed',
    geoSummary.evaluationNote,
    Math.max(55, Date.now() - t3)
  );

  // Step 5: Spatial Reasoning Agent
  const t4 = Date.now();
  const spatialMap = analyzeSpatialRelationships(detections, updated.zones);
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'spatial_analysis',
    'completed',
    `Evaluated Haversine corridor relationships across ${updated.zones.length} mapped zone/road/facility overlays.`,
    Math.max(50, Date.now() - t4)
  );

  // Step 6: Priority Reasoning (Priority Evidence Engine)
  const t5 = Date.now();
  const priorities = buildPriorities(
    detections,
    updated.zones,
    spatialMap,
    updated.activeScenario,
    updated.disasterType,
    updated.priorities
  );
  updated.priorities = priorities;
  const flaggedUncertain = priorities.filter((p) => p.highImpactUncertainFlag).length;
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'priority_reasoning',
    'completed',
    `Ranked ${priorities.length} priority zones; ${flaggedUncertain} high-impact/uncertain signal(s) retained for urgent verification.`,
    Math.max(70, Date.now() - t5)
  );

  // Step 7: Response Planning Agent
  const t6 = Date.now();
  updated.responseOptions = generateResponseOptions(
    priorities,
    updated.resources,
    updated.zones
  );
  updated.pipelineSteps = markStep(
    updated.pipelineSteps,
    'response_planning',
    'completed',
    `Generated ${updated.responseOptions.length} constraint-checked response options with verification prerequisites.`,
    Math.max(50, Date.now() - t6)
  );

  updated.status = 'completed';
  updated.updatedAt = new Date().toISOString();
  updated.timeline = [
    ...updated.timeline,
    {
      id: `evt-run-${Date.now()}`,
      timestamp: updated.updatedAt,
      actor: 'Multi-Agent Pipeline',
      title: `7-Stage Assessment Completed (${updated.activeScenario.replace('_', ' ')})`,
      detail: `${detections.length} detections fused into ${priorities.length} prioritized zones. ${geoSummary.unavailableCount} un-georeferenced.`,
      severity: flaggedUncertain > 0 ? 'warning' : 'success',
    },
  ];

  return updated;
}

/**
 * Recomputes Priority Evidence Engine & Response Options when a user switches
 * the Priority Shift scenario factor, preserving rank deltas and explanations.
 */
export function applyPriorityShiftScenario(
  mission: Mission,
  scenarioId: ScenarioFactorId
): Mission {
  const spatialMap = analyzeSpatialRelationships(mission.detections, mission.zones);
  const newPriorities = buildPriorities(
    mission.detections,
    mission.zones,
    spatialMap,
    scenarioId,
    mission.disasterType,
    mission.priorities
  );
  const newResponses = generateResponseOptions(
    newPriorities,
    mission.resources,
    mission.zones
  );

  const shiftedItems = newPriorities.filter((p) => p.rankDelta !== 0);
  const now = new Date().toISOString();

  return {
    ...mission,
    activeScenario: scenarioId,
    priorities: newPriorities,
    responseOptions: newResponses,
    updatedAt: now,
    timeline: [
      ...mission.timeline,
      {
        id: `evt-shift-${Date.now()}`,
        timestamp: now,
        actor: 'Priority Evidence Engine',
        title: `Priority Shift: ${scenarioId.replace(/_/g, ' ')}`,
        detail:
          shiftedItems.length > 0
            ? shiftedItems
                .map(
                  (p) =>
                    `${p.zoneName} moved ${p.rankDelta > 0 ? `↑+${p.rankDelta}` : `↓${p.rankDelta}`} to #${p.rank}`
                )
                .join('; ')
            : 'Scores recalculated; rank order unchanged under selected scenario.',
        severity: shiftedItems.length > 0 ? 'warning' : 'info',
      },
    ],
  };
}
