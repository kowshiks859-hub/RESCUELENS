import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Compass,
  Cpu,
  FileText,
  Layers,
  ListOrdered,
  Loader2,
  Radar,
  Truck,
} from 'lucide-react';
import type {
  Mission,
  ScenarioDefinition,
  ScenarioFactorId,
  VerificationStatus,
} from '@shared/types';
import {
  assignSampleResource,
  createMissionWithMedia,
  fetchHealth,
  fetchMissions,
  resetSampleMission,
  reviewResponseOption,
  runMissionAnalysis,
  shiftMissionScenario,
  updatePriorityVerification,
} from './api/client';
import { createIllustrativeSampleMission } from '../server/data/sampleFloodMission';
import { SCENARIO_DEFINITIONS } from '../server/agents/priorityAgent';
import {
  applyPriorityShiftScenario,
  executeAssessmentPipeline,
} from '../server/services/pipelineRunner';
import { OverviewPage } from './pages/OverviewPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { EvidenceExplorerPage } from './pages/EvidenceExplorerPage';
import { PriorityQueuePage } from './pages/PriorityQueuePage';
import { ResourcePlanningPage } from './pages/ResourcePlanningPage';
import { MissionReportPage } from './pages/MissionReportPage';
import { IllustrativeBadge } from './components/StatusBadges';

type PageId =
  | 'overview'
  | 'analysis'
  | 'evidence'
  | 'priorities'
  | 'resources'
  | 'report';

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Operations Overview', icon: Activity },
  { id: 'analysis', label: 'Mission Analysis', icon: Cpu },
  { id: 'evidence', label: 'Evidence Explorer', icon: Compass },
  { id: 'priorities', label: 'Priority Queue', icon: ListOrdered },
  { id: 'resources', label: 'Resource Planning', icon: Truck },
  { id: 'report', label: 'Mission Report', icon: FileText },
];

export function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [missions, setMissions] = useState<Mission[]>([]);
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioDefinition[]>([]);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [apiOffline, setApiOffline] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const activeMission =
    missions.find((m) => m.id === activeMissionId) ?? missions[0] ?? null;

  const upsertMission = useCallback((updated: Mission) => {
    setMissions((prev) => {
      const exists = prev.some((m) => m.id === updated.id);
      if (exists) {
        return prev.map((m) => (m.id === updated.id ? updated : m));
      }
      return [updated, ...prev];
    });
    setActiveMissionId(updated.id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [healthData, missionList] = await Promise.all([
          fetchHealth(),
          fetchMissions(),
        ]);
        if (cancelled) return;
        setScenarios(healthData.scenarios);
        setMissions(missionList);
        if (missionList.length > 0) {
          setActiveMissionId(missionList[0].id);
          if (missionList[0].detections.length > 0) {
            setSelectedDetectionId(missionList[0].detections[0].id);
          }
        }
      } catch (_err) {
        if (!cancelled) {
          // Backend unreachable: enter clearly labeled DEMO MODE using existing illustrative flood mission
          setApiOffline(true);
          const demoSample = createIllustrativeSampleMission(true);
          setScenarios(SCENARIO_DEFINITIONS);
          setMissions([demoSample]);
          setActiveMissionId(demoSample.id);
          setSelectedDetectionId(demoSample.detections[0]?.id ?? null);
        }
      } finally {
        if (!cancelled) setLoadingInitial(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const flashSuccess = (msg: string) => {
    setBannerSuccess(msg);
    setTimeout(() => setBannerSuccess(null), 4500);
  };

  const handleResetSampleDemo = async (completed = false) => {
    setIsBusy(true);
    setBannerError(null);
    try {
      if (apiOffline) {
        const sample = createIllustrativeSampleMission(completed);
        upsertMission(sample);
        setSelectedDetectionId(sample.detections[0]?.id ?? null);
        setActivePage('analysis');
        flashSuccess('Demo Mode: Illustrative flood mission staged.');
        return;
      }
      const sample = await resetSampleMission(completed);
      upsertMission(sample);
      setSelectedDetectionId(sample.detections[0]?.id ?? null);
      setActivePage('analysis');
      flashSuccess('Illustrative flood demo mission staged and ready for analysis.');
    } catch (_err) {
      setApiOffline(true);
      const sample = createIllustrativeSampleMission(completed);
      upsertMission(sample);
      setSelectedDetectionId(sample.detections[0]?.id ?? null);
      setActivePage('analysis');
      flashSuccess('Backend unreachable — switched to Demo Mode (Illustrative Sample).');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateUploadedMission = async (formData: FormData) => {
    setIsBusy(true);
    setBannerError(null);
    try {
      const { mission: created, provenanceMode } = await createMissionWithMedia(formData);
      upsertMission(created);
      const analyzed = await runMissionAnalysis(created.id, provenanceMode);
      upsertMission(analyzed);
      setSelectedDetectionId(analyzed.detections[0]?.id ?? null);
      flashSuccess(
        `Mission "${analyzed.name}" created and analyzed (${analyzed.detections.length} candidate detections).`
      );
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to create mission.');
      throw err;
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunAnalysis = async (
    provenanceMode?: 'metadata_derived' | 'estimated' | 'unavailable'
  ) => {
    if (!activeMission) return;
    setIsBusy(true);
    setBannerError(null);
    try {
      const analyzed = apiOffline
        ? await executeAssessmentPipeline(activeMission, provenanceMode)
        : await runMissionAnalysis(activeMission.id, provenanceMode);
      upsertMission(analyzed);
      setSelectedDetectionId(analyzed.detections[0]?.id ?? null);
      flashSuccess(
        `Analysis complete: ${analyzed.detections.length} detections ranked across ${analyzed.priorities.length} priority zones.`
      );
    } catch (err) {
      if (activeMission.isIllustrativeSample) {
        setApiOffline(true);
        const fallback = await executeAssessmentPipeline(activeMission, provenanceMode);
        upsertMission(fallback);
        setSelectedDetectionId(fallback.detections[0]?.id ?? null);
        flashSuccess('Backend unreachable — executed in Demo Mode.');
      } else {
        setBannerError(err instanceof Error ? err.message : 'Analysis failed.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleShiftScenario = async (scenarioId: ScenarioFactorId) => {
    if (!activeMission) return;
    setIsBusy(true);
    setBannerError(null);
    try {
      const updated = apiOffline
        ? applyPriorityShiftScenario(activeMission, scenarioId)
        : await shiftMissionScenario(activeMission.id, scenarioId);
      upsertMission(updated);
      flashSuccess(`Priority Shift applied: ${scenarioId.replace(/_/g, ' ')}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Scenario shift failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateVerification = async (
    priorityId: string,
    status: VerificationStatus
  ) => {
    if (!activeMission) return;
    setBannerError(null);
    try {
      if (apiOffline) {
        upsertMission({
          ...activeMission,
          priorities: activeMission.priorities.map((p) =>
            p.id === priorityId ? { ...p, verificationStatus: status } : p
          ),
        });
        return;
      }
      const updated = await updatePriorityVerification(
        activeMission.id,
        priorityId,
        status
      );
      upsertMission(updated);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleAssignResource = async (resourceId: string, zoneId: string | null) => {
    if (!activeMission) return;
    setBannerError(null);
    try {
      if (apiOffline) {
        upsertMission({
          ...activeMission,
          resources: activeMission.resources.map((r) =>
            r.id === resourceId
              ? {
                  ...r,
                  assignedZoneId: zoneId,
                  status: zoneId ? 'assigned_simulation' : 'available_sample',
                }
              : r
          ),
        });
        return;
      }
      const updated = await assignSampleResource(
        activeMission.id,
        resourceId,
        zoneId
      );
      upsertMission(updated);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Assignment failed.');
    }
  };

  const handleReviewResponse = async (
    responseId: string,
    reviewStatus: 'pending_review' | 'approved' | 'dismissed',
    humanNotes?: string
  ) => {
    if (!activeMission) return;
    setBannerError(null);
    try {
      if (apiOffline) {
        upsertMission({
          ...activeMission,
          responseOptions: activeMission.responseOptions.map((r) =>
            r.id === responseId
              ? {
                  ...r,
                  reviewStatus,
                  humanNotes: humanNotes !== undefined ? humanNotes : r.humanNotes,
                }
              : r
          ),
        });
        return;
      }
      const updated = await reviewResponseOption(
        activeMission.id,
        responseId,
        reviewStatus,
        humanNotes
      );
      upsertMission(updated);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Review update failed.');
    }
  };

  const handleInspectDetectionFromPriority = (detectionId: string) => {
    setSelectedDetectionId(detectionId);
    setActivePage('evidence');
  };

  return (
    <div className="min-h-screen bg-[#111B2A] text-[#F4F6F8]">
      {/* Top Operational Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[#263C58] bg-[#162336]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#EAB83E]/50 bg-[#1B2B42]">
              <Radar className="h-5 w-5 text-[#EAB83E]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#F4F6F8]">
                  RescueLens
                </span>
                <span className="hidden rounded border border-[#263C58] bg-[#111B2A] px-2 py-0.5 font-mono-tech text-[10px] text-[#B2C0D1] sm:inline-block">
                  PROTOTYPE WORKSTATION
                </span>
              </div>
              <p className="text-[11px] text-[#7E90A6]">
                See the impact. Understand the urgency.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {missions.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#7E90A6]" />
                <select
                  aria-label="Select active mission"
                  value={activeMission?.id ?? ''}
                  onChange={(e) => {
                    const next = missions.find((m) => m.id === e.target.value);
                    setActiveMissionId(e.target.value);
                    setSelectedDetectionId(next?.detections[0]?.id ?? null);
                  }}
                  className="max-w-[260px] rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
                >
                  {missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {apiOffline && (
              <IllustrativeBadge label="DEMO MODE (API OFFLINE)" />
            )}
            {activeMission?.isIllustrativeSample && <IllustrativeBadge />}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Primary Workstation Navigation"
          className="border-t border-[#263C58]/80 bg-[#111B2A]"
        >
          <div className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-4 py-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActivePage(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition ${
                    isActive
                      ? 'bg-[#263C58] text-[#F4F6F8] ring-1 ring-[#EAB83E]/50'
                      : 'text-[#B2C0D1] hover:bg-[#1B2B42] hover:text-[#F4F6F8]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      isActive ? 'text-[#EAB83E]' : 'text-[#7E90A6]'
                    }`}
                  />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6">
        {bannerError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-md border border-[#E35858]/60 bg-[#E35858]/15 px-4 py-2.5 text-xs text-[#F69292]"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {bannerSuccess && (
          <div
            role="status"
            className="mb-4 rounded-md border border-[#49B88A]/50 bg-[#49B88A]/15 px-4 py-2.5 text-xs text-[#7DD6B1]"
          >
            {bannerSuccess}
          </div>
        )}

        {loadingInitial ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-[#B2C0D1]">
            <Loader2 className="h-5 w-5 animate-spin text-[#EAB83E]" />
            Initializing RescueLens workstation...
          </div>
        ) : (
          <>
            {activePage === 'overview' && (
              <OverviewPage
                mission={activeMission}
                onStartNewAssessment={() => handleResetSampleDemo(false)}
                onLaunchSampleDemo={() => handleResetSampleDemo(true)}
                onOpenPage={(p) => setActivePage(p)}
              />
            )}

            {activePage === 'analysis' && (
              <AnalysisPage
                mission={activeMission}
                isBusy={isBusy}
                apiOffline={apiOffline}
                onRunAnalysis={handleRunAnalysis}
                onResetSampleForDemo={() => handleResetSampleDemo(false)}
                onCreateUploadedMission={handleCreateUploadedMission}
                onGoToEvidence={() => setActivePage('evidence')}
              />
            )}

            {activePage === 'evidence' && (
              <EvidenceExplorerPage
                mission={activeMission}
                selectedDetectionId={selectedDetectionId}
                onSelectDetection={(id) => setSelectedDetectionId(id)}
              />
            )}

            {activePage === 'priorities' && (
              <PriorityQueuePage
                mission={activeMission}
                scenarios={scenarios}
                isBusy={isBusy}
                onShiftScenario={handleShiftScenario}
                onUpdateVerification={handleUpdateVerification}
                onInspectDetectionInExplorer={handleInspectDetectionFromPriority}
                onProceedToResources={() => setActivePage('resources')}
              />
            )}

            {activePage === 'resources' && (
              <ResourcePlanningPage
                mission={activeMission}
                onAssignResource={handleAssignResource}
                onReviewResponse={handleReviewResponse}
                onBackToPriorities={() => setActivePage('priorities')}
                onProceedToReport={() => setActivePage('report')}
              />
            )}

            {activePage === 'report' && (
              <MissionReportPage mission={activeMission} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
