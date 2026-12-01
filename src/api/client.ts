import type {
  Mission,
  ScenarioDefinition,
  ScenarioFactorId,
  VerificationStatus,
} from '@shared/types';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchHealth(): Promise<{
  ok: boolean;
  agentMode: 'deterministic_prototype' | 'hybrid_llm_assisted';
  scenarios: ScenarioDefinition[];
}> {
  const res = await fetch('/api/health');
  return parseJsonOrThrow(res);
}

export async function fetchMissions(): Promise<Mission[]> {
  const res = await fetch('/api/missions');
  const data = await parseJsonOrThrow<{ missions: Mission[] }>(res);
  return data.missions;
}

export async function fetchMission(id: string): Promise<Mission> {
  const res = await fetch(`/api/missions/${encodeURIComponent(id)}`);
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export async function resetSampleMission(completed = false): Promise<Mission> {
  const res = await fetch(`/api/missions/sample/reset?completed=${completed}`, {
    method: 'POST',
  });
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export async function createMissionWithMedia(formData: FormData): Promise<{
  mission: Mission;
  provenanceMode: 'metadata_derived' | 'estimated' | 'unavailable';
}> {
  const res = await fetch('/api/missions', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow(res);
}

export async function runMissionAnalysis(
  missionId: string,
  provenanceMode?: 'metadata_derived' | 'estimated' | 'unavailable'
): Promise<Mission> {
  const res = await fetch(`/api/missions/${encodeURIComponent(missionId)}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provenanceMode }),
  });
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export async function shiftMissionScenario(
  missionId: string,
  scenarioId: ScenarioFactorId
): Promise<Mission> {
  const res = await fetch(`/api/missions/${encodeURIComponent(missionId)}/scenario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenarioId }),
  });
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export async function updatePriorityVerification(
  missionId: string,
  priorityId: string,
  verificationStatus: VerificationStatus
): Promise<Mission> {
  const res = await fetch(
    `/api/missions/${encodeURIComponent(missionId)}/priorities/${encodeURIComponent(priorityId)}/verify`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verificationStatus }),
    }
  );
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export async function assignSampleResource(
  missionId: string,
  resourceId: string,
  zoneId: string | null
): Promise<Mission> {
  const res = await fetch(
    `/api/missions/${encodeURIComponent(missionId)}/resources/${encodeURIComponent(resourceId)}/assign`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zoneId }),
    }
  );
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export async function reviewResponseOption(
  missionId: string,
  responseId: string,
  reviewStatus: 'pending_review' | 'approved' | 'dismissed',
  humanNotes?: string
): Promise<Mission> {
  const res = await fetch(
    `/api/missions/${encodeURIComponent(missionId)}/responses/${encodeURIComponent(responseId)}/review`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewStatus, humanNotes }),
    }
  );
  const data = await parseJsonOrThrow<{ mission: Mission }>(res);
  return data.mission;
}

export function getExportCsvUrl(missionId: string): string {
  return `/api/missions/${encodeURIComponent(missionId)}/export/csv`;
}

export function getExportGeoJsonUrl(missionId: string): string {
  return `/api/missions/${encodeURIComponent(missionId)}/export/geojson`;
}
