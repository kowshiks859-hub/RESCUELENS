import type {
  Detection,
  MediaAsset,
  Mission,
  PipelineStep,
  SampleResource,
  ZoneFeature,
} from '../../shared/types.js';
import { summarizeGeoreferencing } from '../agents/geospatialAgent.js';
import { analyzeSpatialRelationships } from '../agents/spatialReasoningAgent.js';
import { buildPriorities } from '../agents/priorityAgent.js';
import { generateResponseOptions } from '../agents/responsePlanningAgent.js';

export const ILLUSTRATIVE_DISCLAIMER =
  'ILLUSTRATIVE PROTOTYPE SAMPLE — Simulated disaster scenario for evaluation and demonstration. Not live satellite, GNSS, or active emergency dispatch data.';

export function createInitialPipelineSteps(): PipelineStep[] {
  return [
    {
      stepKey: 'data_ingestion',
      label: 'Data Ingestion',
      agentName: 'Ingestion Validator',
      status: 'pending',
      durationMs: 0,
      summary: 'Awaiting media and telemetry inputs.',
      startedAt: null,
      completedAt: null,
    },
    {
      stepKey: 'object_detection',
      label: 'Object Detection',
      agentName: 'Vision Agent',
      status: 'pending',
      durationMs: 0,
      summary: 'Detects stranded persons, flooded structures, vehicles, bridges, and obstructions.',
      startedAt: null,
      completedAt: null,
    },
    {
      stepKey: 'damage_assessment',
      label: 'Damage Assessment',
      agentName: 'Damage Assessment Agent',
      status: 'pending',
      durationMs: 0,
      summary: 'Evaluates visible damage indicators and documents visual uncertainty.',
      startedAt: null,
      completedAt: null,
    },
    {
      stepKey: 'georeferencing',
      label: 'Georeferencing',
      agentName: 'Geospatial Agent',
      status: 'pending',
      durationMs: 0,
      summary: 'Projects coordinates from valid GNSS/orientation metadata and logs provenance.',
      startedAt: null,
      completedAt: null,
    },
    {
      stepKey: 'spatial_analysis',
      label: 'Spatial Analysis',
      agentName: 'Spatial Reasoning Agent',
      status: 'pending',
      durationMs: 0,
      summary: 'Measures corridor proximity to roads, bridges, and critical facilities.',
      startedAt: null,
      completedAt: null,
    },
    {
      stepKey: 'priority_reasoning',
      label: 'Priority Reasoning',
      agentName: 'Priority Evidence Engine',
      status: 'pending',
      durationMs: 0,
      summary: 'Separates Potential Impact from Evidence Confidence into an explainable queue.',
      startedAt: null,
      completedAt: null,
    },
    {
      stepKey: 'response_planning',
      label: 'Response Planning',
      agentName: 'Response Planning Agent',
      status: 'pending',
      durationMs: 0,
      summary: 'Pairs prioritized zones with sample units while enforcing access constraints.',
      startedAt: null,
      completedAt: null,
    },
  ];
}

export function getIllustrativeFloodSampleData(): {
  media: MediaAsset[];
  detections: Detection[];
  zones: ZoneFeature[];
  resources: SampleResource[];
} {
  const media: MediaAsset[] = [
    {
      id: 'media-01',
      filename: 'UAS_RB01_ElmTerrace_0814Z.svg',
      mediaType: 'image',
      url: '/samples/frame-01-elm-terrace.svg',
      width: 1200,
      height: 750,
      capturedAt: '2026-12-01T08:14:22Z',
      sourceLabel: 'Illustrative UAS-01 Nadir RGB',
      isIllustrativeSample: true,
      gnssMetadata: {
        lat: 44.9814,
        lon: -93.2682,
        altitudeMeters: 68,
        pitchDeg: -88,
        yawDeg: 14,
        fovDeg: 78,
        hdop: 1.2,
        provenanceLabel: 'Illustrative Sample Telemetry',
      },
      notes: 'Low-altitude pass over Elm Street residential terrace showing roof-level inundation.',
    },
    {
      id: 'media-02',
      filename: 'UAS_RB02_NorthspanBridge_0819Z.svg',
      mediaType: 'image',
      url: '/samples/frame-02-northspan-bridge.svg',
      width: 1200,
      height: 750,
      capturedAt: '2026-12-01T08:19:05Z',
      sourceLabel: 'Illustrative UAS-01 Oblique RGB',
      isIllustrativeSample: true,
      gnssMetadata: {
        lat: 44.9792,
        lon: -93.2641,
        altitudeMeters: 82,
        pitchDeg: -65,
        yawDeg: 42,
        fovDeg: 74,
        hdop: 1.5,
        provenanceLabel: 'Illustrative Sample Telemetry',
      },
      notes: 'Oblique inspection of Northspan Truss Bridge west abutment and debris pileup.',
    },
    {
      id: 'media-03',
      filename: 'UAS_RB03_WestbankClinic_0824Z.svg',
      mediaType: 'image',
      url: '/samples/frame-03-westbank-clinic.svg',
      width: 1200,
      height: 750,
      capturedAt: '2026-12-01T08:24:40Z',
      sourceLabel: 'Illustrative UAS-02 Nadir RGB',
      isIllustrativeSample: true,
      gnssMetadata: {
        lat: 44.9768,
        lon: -93.2715,
        altitudeMeters: 75,
        pitchDeg: -89,
        yawDeg: 5,
        fovDeg: 78,
        hdop: 1.1,
        provenanceLabel: 'Illustrative Sample Telemetry',
      },
      notes: 'Westbank Community Clinic perimeter road and ambulance bay apron.',
    },
    {
      id: 'media-04',
      filename: 'UAS_RB04_CedarUnderpass_0829Z.svg',
      mediaType: 'image',
      url: '/samples/frame-04-cedar-underpass.svg',
      width: 1200,
      height: 750,
      capturedAt: '2026-12-01T08:29:12Z',
      sourceLabel: 'Illustrative UAS-02 Glare/Shadow Frame',
      isIllustrativeSample: true,
      gnssMetadata: {
        lat: 44.9746,
        lon: -93.2624,
        altitudeMeters: 96,
        pitchDeg: -58,
        yawDeg: 112,
        fovDeg: 78,
        hdop: 2.9,
        provenanceLabel: 'Illustrative Sample Telemetry (Degraded HDOP)',
      },
      notes: 'Heavy tree-canopy shadow and water glare over Cedar Ave rail underpass.',
    },
    {
      id: 'media-05',
      filename: 'UAS_RB05_SouthSubstation_0835Z.svg',
      mediaType: 'image',
      url: '/samples/frame-05-south-substation.svg',
      width: 1200,
      height: 750,
      capturedAt: '2026-12-01T08:35:50Z',
      sourceLabel: 'Illustrative UAS-01 Nadir RGB',
      isIllustrativeSample: true,
      gnssMetadata: {
        lat: 44.9722,
        lon: -93.2588,
        altitudeMeters: 72,
        pitchDeg: -90,
        yawDeg: 0,
        fovDeg: 78,
        hdop: 1.3,
        provenanceLabel: 'Illustrative Sample Telemetry',
      },
      notes: 'South Levee Substation fenced pad above current water contour.',
    },
  ];

  const zones: ZoneFeature[] = [
    {
      id: 'zone-elm-terrace',
      name: 'Zone A — Elm St. Residential Terrace',
      zoneType: 'affected_area',
      status: 'Active Roofline Inundation (Illustrative)',
      accessConstraint: 'Ground roads submerged (>1.1m); requires shallow-draft swift-water boat or hoist.',
      geometryType: 'polygon',
      coordinates: [
        [44.9822, -93.2696],
        [44.9822, -93.2668],
        [44.9805, -93.2668],
        [44.9805, -93.2696],
      ],
      isIllustrativeSample: true,
    },
    {
      id: 'zone-northspan-bridge',
      name: 'Zone B — Northspan Truss Bridge',
      zoneType: 'bridge',
      status: 'Compromised Abutment / Scour Suspected',
      accessConstraint: 'Restricted: Heavy rescue trucks prohibited pending structural inspection.',
      geometryType: 'polyline',
      coordinates: [
        [44.9794, -93.2654],
        [44.9791, -93.2628],
      ],
      isIllustrativeSample: true,
    },
    {
      id: 'zone-westbank-clinic',
      name: 'Zone C — Westbank Community Clinic',
      zoneType: 'facility',
      facilityKind: 'hospital',
      status: 'Operational / Eastern Approach Encroached',
      accessConstraint: 'Primary east lane partially blocked; west frontage accessible via Riverview Rd.',
      geometryType: 'point',
      coordinates: [[44.9768, -93.2715]],
      isIllustrativeSample: true,
    },
    {
      id: 'zone-cedar-underpass',
      name: 'Zone D — Cedar Ave Rail Underpass',
      zoneType: 'affected_area',
      status: 'Flooded Underpass — Unverified Vehicle Occupancy',
      accessConstraint: 'Impassable to wheeled vehicles; murky water & overhead wires limit boat entry.',
      geometryType: 'polygon',
      coordinates: [
        [44.9754, -93.2638],
        [44.9754, -93.2610],
        [44.9739, -93.2610],
        [44.9739, -93.2638],
      ],
      isIllustrativeSample: true,
    },
    {
      id: 'zone-south-substation',
      name: 'Zone E — South Levee Substation',
      zoneType: 'facility',
      facilityKind: 'substation',
      status: 'Dry Pad / Berm Toe Saturation',
      accessConstraint: 'Passable via South Dike Service Road (gravel).',
      geometryType: 'point',
      coordinates: [[44.9722, -93.2588]],
      isIllustrativeSample: true,
    },
    {
      id: 'road-riverview-corridor',
      name: 'Riverview Arterial Rd',
      zoneType: 'road_segment',
      status: 'Passable South of Clinic',
      accessConstraint: 'Single-lane emergency corridor passable up to 12T.',
      geometryType: 'polyline',
      coordinates: [
        [44.9825, -93.2718],
        [44.9790, -93.2716],
        [44.9766, -93.2714],
        [44.9732, -93.2698],
      ],
      isIllustrativeSample: true,
    },
    {
      id: 'road-cedar-arterial',
      name: 'Cedar Ave East-West Link',
      zoneType: 'road_segment',
      status: 'Blocked at Rail Underpass',
      accessConstraint: 'Cut off by >1.4m standing water at Zone D.',
      geometryType: 'polyline',
      coordinates: [
        [44.9767, -93.2708],
        [44.9752, -93.2652],
        [44.9746, -93.2624],
        [44.9740, -93.2582],
      ],
      isIllustrativeSample: true,
    },
  ];

  const detections: Detection[] = [
    {
      id: 'det-01',
      mediaId: 'media-01',
      objectClass: 'rooftop_shelter_signal',
      label: 'Stranded Persons on Pitched Roof (2 visible)',
      confidence: 0.91,
      bbox: { x: 0.34, y: 0.29, width: 0.14, height: 0.16 },
      timestamp: '2026-12-01T08:14:22Z',
      location: {
        lat: 44.98155,
        lon: -93.26838,
        provenance: 'illustrative_sample',
        quality: 'estimated_moderate',
        estimatedErrorMeters: 4.6,
        validated: false,
        methodNote: 'Illustrative sample telemetry projection (68m nadir, HDOP 1.2, unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-01 Nadir RGB (Frame 01)',
      damageAssessment: {
        severity: 'severe',
        indicators: [
          'Two individuals waving high-visibility tarp on gable roof ridge',
          'Waterline reaches lower eaves (~2.1m estimated local inundation)',
        ],
        uncertaintyNote:
          'Attic/interior occupancy cannot be seen; visible count (2) is a minimum floor.',
        claimGuard:
          'Do not assume total household occupancy is limited to the 2 individuals visible on roof.',
      },
      zoneId: 'zone-elm-terrace',
      isIllustrativeSample: true,
    },
    {
      id: 'det-02',
      mediaId: 'media-01',
      objectClass: 'flooded_structure',
      label: 'Inundated Residential Duplex',
      confidence: 0.87,
      bbox: { x: 0.56, y: 0.48, width: 0.22, height: 0.21 },
      timestamp: '2026-12-01T08:14:22Z',
      location: {
        lat: 44.98118,
        lon: -93.26785,
        provenance: 'illustrative_sample',
        quality: 'estimated_moderate',
        estimatedErrorMeters: 4.8,
        validated: false,
        methodNote: 'Illustrative sample telemetry projection (68m nadir, HDOP 1.2, unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-01 Nadir RGB (Frame 01)',
      damageAssessment: {
        severity: 'moderate',
        indicators: [
          'Turbid floodwater surrounding 100% of ground-floor perimeter',
          'Porch steps and parked sedan completely submerged',
        ],
        uncertaintyNote:
          'Structural foundation scour and energized utility status are unobservable visually.',
        claimGuard:
          'Exterior flooding visible; interior structural safety and occupancy unconfirmed.',
      },
      zoneId: 'zone-elm-terrace',
      isIllustrativeSample: true,
    },
    {
      id: 'det-03',
      mediaId: 'media-02',
      objectClass: 'damaged_bridge',
      label: 'Bridge West Abutment Scour & Timber Pileup',
      confidence: 0.78,
      bbox: { x: 0.22, y: 0.36, width: 0.38, height: 0.26 },
      timestamp: '2026-12-01T08:19:05Z',
      location: {
        lat: 44.97925,
        lon: -93.26445,
        provenance: 'illustrative_sample',
        quality: 'estimated_moderate',
        estimatedErrorMeters: 7.4,
        validated: false,
        methodNote: 'Illustrative sample oblique projection (82m, pitch -65°, HDOP 1.5, unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-01 Oblique RGB (Frame 02)',
      damageAssessment: {
        severity: 'severe',
        indicators: [
          'Asphalt settlement crack at west bridge approach slab',
          'Heavy driftwood debris pressing against central pier',
        ],
        uncertaintyNote:
          'Underwater pier footing erosion cannot be inspected from surface RGB imagery.',
        claimGuard:
          'Bridge load capacity cannot be certified visually; treat as unsafe for heavy apparatus.',
      },
      zoneId: 'zone-northspan-bridge',
      isIllustrativeSample: true,
    },
    {
      id: 'det-04',
      mediaId: 'media-03',
      objectClass: 'critical_facility',
      label: 'Westbank Community Clinic Complex',
      confidence: 0.93,
      bbox: { x: 0.18, y: 0.22, width: 0.42, height: 0.36 },
      timestamp: '2026-12-01T08:24:40Z',
      location: {
        lat: 44.97682,
        lon: -93.27148,
        provenance: 'illustrative_sample',
        quality: 'estimated_moderate',
        estimatedErrorMeters: 4.3,
        validated: false,
        methodNote: 'Illustrative sample telemetry projection (75m nadir, HDOP 1.1, unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-02 Nadir RGB (Frame 03)',
      damageAssessment: {
        severity: 'minor',
        indicators: [
          'Clinic roof and main ambulance bay remain above flood contour',
          'Standing water encroaching onto eastern parking apron',
        ],
        uncertaintyNote:
          'Internal backup generator fuel reserve and patient surge load are unknown from aerial imagery.',
        claimGuard:
          'Exterior dry pad does not confirm uninterrupted internal power or medical supply status.',
      },
      zoneId: 'zone-westbank-clinic',
      isIllustrativeSample: true,
    },
    {
      id: 'det-05',
      mediaId: 'media-03',
      objectClass: 'blocked_road',
      label: 'Downed Tree & Debris Across Clinic East Approach',
      confidence: 0.84,
      bbox: { x: 0.66, y: 0.52, width: 0.24, height: 0.22 },
      timestamp: '2026-12-01T08:24:40Z',
      location: {
        lat: 44.97668,
        lon: -93.27082,
        provenance: 'illustrative_sample',
        quality: 'estimated_moderate',
        estimatedErrorMeters: 4.5,
        validated: false,
        methodNote: 'Illustrative sample telemetry projection (75m nadir, HDOP 1.1, unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-02 Nadir RGB (Frame 03)',
      damageAssessment: {
        severity: 'moderate',
        indicators: [
          'Uprooted cottonwood trunk spanning both eastbound ambulance lanes',
        ],
        uncertaintyNote: 'Possible entangled overhead service line hidden in foliage.',
        claimGuard:
          'Check for energized utility wires before deploying chainsaw clearance crew.',
      },
      zoneId: 'zone-westbank-clinic',
      isIllustrativeSample: true,
    },
    {
      id: 'det-06',
      mediaId: 'media-04',
      objectClass: 'submerged_vehicle',
      label: 'Partially Submerged SUV in Rail Underpass (Shadowed)',
      confidence: 0.51,
      bbox: { x: 0.41, y: 0.44, width: 0.18, height: 0.15 },
      timestamp: '2026-12-01T08:29:12Z',
      location: {
        lat: 44.97462,
        lon: -93.26235,
        provenance: 'illustrative_sample',
        quality: 'low_unvalidated',
        estimatedErrorMeters: 12.8,
        validated: false,
        methodNote: 'Degraded telemetry (96m oblique -58°, HDOP 2.9, >10m error band — unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-02 Glare/Shadow Frame (Frame 04)',
      damageAssessment: {
        severity: 'uncertain',
        indicators: [
          'Vehicle roofline silhouette barely visible beneath bridge shadow and specular glare',
        ],
        uncertaintyNote:
          'Specular water glare and low confidence (51%) obscure whether doors are open or occupants remain inside.',
        claimGuard:
          'High potential entrapment risk but unconfirmed visually — requires immediate low-altitude or thermal verification.',
      },
      zoneId: 'zone-cedar-underpass',
      isIllustrativeSample: true,
    },
    {
      id: 'det-07',
      mediaId: 'media-05',
      objectClass: 'flooded_structure',
      label: 'South Levee Substation Berm Toe Seepage',
      confidence: 0.79,
      bbox: { x: 0.28, y: 0.35, width: 0.36, height: 0.28 },
      timestamp: '2026-12-01T08:35:50Z',
      location: {
        lat: 44.97222,
        lon: -93.25882,
        provenance: 'illustrative_sample',
        quality: 'estimated_moderate',
        estimatedErrorMeters: 4.9,
        validated: false,
        methodNote: 'Illustrative sample telemetry projection (72m nadir, HDOP 1.3, unvalidated)',
      },
      sourceInfo: 'Illustrative UAS-01 Nadir RGB (Frame 05)',
      damageAssessment: {
        severity: 'minor',
        indicators: [
          'Transformer yard gravel pad dry; pooling water along outer south berm toe',
        ],
        uncertaintyNote: 'Subsurface berm piping/seepage rate requires ground gauge inspection.',
        claimGuard: 'Current electrical energization state cannot be inferred visually.',
      },
      zoneId: 'zone-south-substation',
      isIllustrativeSample: true,
    },
  ];

  const resources: SampleResource[] = [
    {
      id: 'res-boat-01',
      name: 'Swift-Water Rescue Boat Alpha-1 (SAMPLE)',
      unitType: 'swift_water_boat',
      status: 'available_sample',
      capacityLabel: '4 crew • 6 evacuee capacity • shallow draft',
      baseLocationName: 'East Boat Ramp Staging (Illustrative)',
      coordinates: [44.9802, -93.2610],
      accessRequirements: 'Requires >0.5m navigable water depth; avoids overhead bridge wires.',
      assignedZoneId: null,
      isIllustrativeSample: true,
    },
    {
      id: 'res-uas-02',
      name: 'Thermal/Optical Recon UAS Falcon-2 (SAMPLE)',
      unitType: 'heavy_drone',
      status: 'available_sample',
      capacityLabel: '38 min endurance • EO/IR gimbal',
      baseLocationName: 'Forward Launch Pad West (Illustrative)',
      coordinates: [44.9785, -93.2735],
      accessRequirements: 'Airspace clearance <120m AGL; unaffected by road flooding.',
      assignedZoneId: null,
      isIllustrativeSample: true,
    },
    {
      id: 'res-med-04',
      name: 'Mobile Triage & Generator Rig Med-4 (SAMPLE)',
      unitType: 'medical_triage',
      status: 'available_sample',
      capacityLabel: '12-bed stabilization • 45kW diesel backup',
      baseLocationName: 'South Highway Depot (Illustrative)',
      coordinates: [44.9718, -93.2690],
      accessRequirements: '11T wheeled truck; CANNOT cross compromised Northspan Bridge.',
      assignedZoneId: null,
      isIllustrativeSample: true,
    },
    {
      id: 'res-eng-02',
      name: 'Road Clearance & Bridge Rig Eng-2 (SAMPLE)',
      unitType: 'engineering_clearance',
      status: 'available_sample',
      capacityLabel: 'Chainsaw/winch crew + structural laser probe',
      baseLocationName: 'Westbank Municipal Yard (Illustrative)',
      coordinates: [44.9750, -93.2742],
      accessRequirements: 'Requires passable dry approach road (Riverview Arterial).',
      assignedZoneId: null,
      isIllustrativeSample: true,
    },
    {
      id: 'res-comms-01',
      name: 'Tethered Mesh Comms Relay Van (SAMPLE)',
      unitType: 'comms_relay',
      status: 'available_sample',
      capacityLabel: '5km VHF/LTE repeater coverage',
      baseLocationName: 'Highground Overlook (Illustrative)',
      coordinates: [44.9735, -93.2575],
      accessRequirements: 'Dry parking pad >= 6m x 4m.',
      assignedZoneId: null,
      isIllustrativeSample: true,
    },
  ];

  return { media, detections, zones, resources };
}

export function createIllustrativeSampleMission(runCompleted = false): Mission {
  const { media, detections, zones, resources } = getIllustrativeFloodSampleData();
  const now = new Date().toISOString();

  const mission: Mission = {
    id: 'mission-riverbend-sample',
    name: 'Riverbend Basin Flash Flood (Illustrative Demo)',
    disasterType: 'flood',
    status: runCompleted ? 'completed' : 'ready',
    isIllustrativeSample: true,
    disclaimer: ILLUSTRATIVE_DISCLAIMER,
    regionLabel: 'Riverbend Sector (Illustrative Coordinates)',
    createdAt: '2026-12-01T08:10:00Z',
    updatedAt: now,
    agentMode:
      typeof process !== 'undefined' && process.env?.GEMINI_API_KEY?.trim()
        ? 'hybrid_llm_assisted'
        : 'deterministic_prototype',
    dataSourceStatus: {
      imageryCount: media.length,
      videoCount: 0,
      gnssTelemetryStatus: 'illustrative_sample',
      gisContextStatus: 'loaded_illustrative',
    },
    activeScenario: 'baseline',
    pipelineSteps: createInitialPipelineSteps(),
    media,
    detections: runCompleted ? detections : [],
    zones,
    priorities: [],
    resources,
    responseOptions: [],
    timeline: [
      {
        id: 'evt-init',
        timestamp: '2026-12-01T08:10:00Z',
        actor: 'System',
        title: 'Illustrative Flood Mission Staged',
        detail: '5 sample aerial frames, 7 GIS corridor/zone overlays, and 5 illustrative resources staged.',
        severity: 'info',
      },
    ],
    georeferenceSummary: summarizeGeoreferencing(runCompleted ? detections : []),
    metadataNotes:
      'Prepared illustrative flood scenario demonstrating multi-agent evidence fusion, high-impact/uncertain verification flagging, and scenario Priority Shift.',
  };

  if (runCompleted) {
    const spatialMap = analyzeSpatialRelationships(detections, zones);
    mission.priorities = buildPriorities(
      detections,
      zones,
      spatialMap,
      'baseline',
      mission.disasterType
    );
    mission.responseOptions = generateResponseOptions(mission.priorities, resources, zones);
    mission.pipelineSteps = mission.pipelineSteps.map((s) => ({
      ...s,
      status: 'completed',
      durationMs: 140,
      startedAt: now,
      completedAt: now,
      summary: `${s.agentName} completed deterministic pass on illustrative flood dataset.`,
    }));
    mission.timeline.push({
      id: 'evt-complete',
      timestamp: now,
      actor: 'Priority Evidence Engine',
      title: 'Initial Assessment Completed (Baseline)',
      detail: `Ranked ${mission.priorities.length} priority zones from ${detections.length} structured detections.`,
      severity: 'success',
    });
  }

  return mission;
}
