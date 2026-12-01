export type DisasterType =
  | 'flood'
  | 'earthquake'
  | 'wildfire'
  | 'landslide'
  | 'cyclone'
  | 'infrastructure';

export type CoordinateProvenance =
  | 'metadata_derived'
  | 'estimated'
  | 'illustrative_sample'
  | 'unavailable';

export type CoordinateQuality =
  | 'validated_high'
  | 'estimated_moderate'
  | 'low_unvalidated'
  | 'unavailable';

export type VerificationStatus =
  | 'unverified'
  | 'needs_verification'
  | 'verified'
  | 'dismissed';

export type PriorityCategory =
  | 'immediate_life_safety'
  | 'urgent_verification'
  | 'critical_infrastructure'
  | 'access_corridor'
  | 'monitor';

export type ScenarioFactorId =
  | 'baseline'
  | 'rising_floodwaters'
  | 'bridge_compromised'
  | 'medical_surge'
  | 'nightfall_visibility';

export interface ScenarioDefinition {
  id: ScenarioFactorId;
  label: string;
  shortLabel: string;
  description: string;
  assumptionNote: string;
}

export interface BoundingBox {
  /** Normalized [0..1] left coordinate */
  x: number;
  /** Normalized [0..1] top coordinate */
  y: number;
  /** Normalized [0..1] width */
  width: number;
  /** Normalized [0..1] height */
  height: number;
}

export interface GeoLocation {
  lat: number;
  lon: number;
  provenance: CoordinateProvenance;
  quality: CoordinateQuality;
  estimatedErrorMeters: number | null;
  validated: boolean;
  methodNote: string;
}

export interface DamageAssessment {
  severity: 'none' | 'minor' | 'moderate' | 'severe' | 'uncertain';
  indicators: string[];
  uncertaintyNote: string;
  /** Explicit guard explaining what cannot be claimed from visual evidence alone */
  claimGuard: string;
}

export interface Detection {
  id: string;
  mediaId: string;
  objectClass:
    | 'stranded_person'
    | 'submerged_vehicle'
    | 'flooded_structure'
    | 'damaged_bridge'
    | 'blocked_road'
    | 'critical_facility'
    | 'debris_obstruction'
    | 'rooftop_shelter_signal';
  label: string;
  confidence: number; // 0..1
  bbox: BoundingBox;
  timestamp: string;
  location: GeoLocation | null;
  sourceInfo: string;
  damageAssessment: DamageAssessment;
  zoneId: string;
  isIllustrativeSample: boolean;
}

export interface GnssMetadata {
  lat?: number;
  lon?: number;
  altitudeMeters?: number;
  pitchDeg?: number;
  yawDeg?: number;
  fovDeg?: number;
  hdop?: number;
  provenanceLabel: string;
}

export interface MediaAsset {
  id: string;
  filename: string;
  mediaType: 'image' | 'video';
  url: string;
  width: number;
  height: number;
  capturedAt: string;
  sourceLabel: string;
  isIllustrativeSample: boolean;
  gnssMetadata: GnssMetadata;
  notes?: string;
}

export interface ZoneFeature {
  id: string;
  name: string;
  zoneType: 'affected_area' | 'road_segment' | 'bridge' | 'facility';
  facilityKind?: 'hospital' | 'shelter' | 'substation' | 'command_post';
  status: string;
  accessConstraint: string;
  /** Polygon ring or polyline or point [lat, lon] */
  geometryType: 'polygon' | 'polyline' | 'point';
  coordinates: [number, number][];
  isIllustrativeSample: boolean;
}

export interface ScoreBreakdown {
  lifeSafety: number;
  infrastructureCriticality: number;
  hazardEscalation: number;
  accessIsolation: number;
  scenarioAdjustment: number;
  scenarioDeltaReason: string;
}

export interface PriorityItem {
  id: string;
  rank: number;
  previousRank: number | null;
  rankDelta: number; // positive = moved up in urgency
  category: PriorityCategory;
  zoneId: string;
  zoneName: string;
  /** 1. What was observed? */
  whatObserved: string;
  /** 2. Where was it observed? */
  whereObserved: string;
  /** 3. What evidence supports it? */
  supportingEvidence: string[];
  /** 4. What is the confidence and uncertainty? */
  confidenceAndUncertainty: {
    evidenceConfidence: number; // 0..100
    confidenceLabel: 'High' | 'Moderate' | 'Low / Uncertain';
    uncertaintyFactors: string[];
  };
  /** 5. Why does it matter? */
  whyItMatters: string;
  /** 6. What should be verified? */
  whatToVerify: string[];
  /** 7. What response option is suggested? */
  suggestedResponse: string;
  potentialImpactScore: number; // 0..100
  evidenceConfidenceScore: number; // 0..100
  compositePriorityScore: number; // 0..100
  highImpactUncertainFlag: boolean;
  scoreBreakdown: ScoreBreakdown;
  detectionIds: string[];
  spatialContextSummary: string;
  accessibilityConsiderations: string;
  verificationStatus: VerificationStatus;
  location: GeoLocation | null;
  isIllustrativeSample: boolean;
}

export interface SampleResource {
  id: string;
  name: string;
  unitType: 'swift_water_boat' | 'heavy_drone' | 'medical_triage' | 'engineering_clearance' | 'comms_relay';
  status: 'available_sample' | 'assigned_simulation' | 'constrained';
  capacityLabel: string;
  baseLocationName: string;
  coordinates: [number, number];
  accessRequirements: string;
  assignedZoneId: string | null;
  isIllustrativeSample: true;
}

export interface ResponseOption {
  id: string;
  priorityId: string;
  zoneId: string;
  title: string;
  resourceCategory?:
    | 'rescue_support'
    | 'medical_support'
    | 'transport'
    | 'supplies'
    | 'communication_support';
  estimatedNeedLabel?: string;
  recommendationReason?: string;
  reviewStatus?: 'pending_review' | 'approved' | 'dismissed';
  humanNotes?: string;
  recommendedUnitTypes: SampleResource['unitType'][];
  routeNotes: string;
  assumptions: string[];
  verificationPrerequisites: string[];
  isIllustrativeSample: boolean;
}

export type PipelineStepStatus = 'pending' | 'running' | 'completed' | 'error';

export interface PipelineStep {
  stepKey:
    | 'data_ingestion'
    | 'object_detection'
    | 'damage_assessment'
    | 'georeferencing'
    | 'spatial_analysis'
    | 'priority_reasoning'
    | 'response_planning';
  label: string;
  agentName: string;
  status: PipelineStepStatus;
  durationMs: number;
  summary: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  actor: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
}

export interface GeoreferenceSummary {
  targetMeanErrorMeters: number; // 10m challenge target
  estimatedMeanErrorMeters: number | null;
  meetsTargetWithoutValidation: false;
  validatedCount: number;
  estimatedCount: number;
  illustrativeCount: number;
  unavailableCount: number;
  evaluationNote: string;
}

export interface Mission {
  id: string;
  name: string;
  disasterType: DisasterType;
  status: 'ready' | 'analyzing' | 'completed' | 'error';
  isIllustrativeSample: boolean;
  disclaimer: string;
  regionLabel: string;
  createdAt: string;
  updatedAt: string;
  agentMode: 'deterministic_prototype' | 'hybrid_llm_assisted';
  dataSourceStatus: {
    imageryCount: number;
    videoCount: number;
    gnssTelemetryStatus: 'metadata_present' | 'partial' | 'unavailable' | 'illustrative_sample';
    gisContextStatus: 'loaded_illustrative' | 'corridor_overlay' | 'unavailable';
  };
  activeScenario: ScenarioFactorId;
  pipelineSteps: PipelineStep[];
  media: MediaAsset[];
  detections: Detection[];
  zones: ZoneFeature[];
  priorities: PriorityItem[];
  resources: SampleResource[];
  responseOptions: ResponseOption[];
  timeline: TimelineEvent[];
  georeferenceSummary: GeoreferenceSummary;
  metadataNotes?: string;
}

export interface CreateMissionPayload {
  name: string;
  disasterType: DisasterType;
  metadataNotes?: string;
  gnssLat?: number;
  gnssLon?: number;
  altitudeMeters?: number;
  pitchDeg?: number;
  yawDeg?: number;
  fovDeg?: number;
  hdop?: number;
  coordinateProvenanceMode: 'metadata_derived' | 'estimated' | 'unavailable';
}
