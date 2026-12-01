import React from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Clock,
  Compass,
  Database,
  Play,
  ShieldCheck,
} from 'lucide-react';
import type { Mission } from '@shared/types';
import {
  AgentModeChip,
  IllustrativeBadge,
  PriorityCategoryBadge,
  VerificationBadge,
} from '../components/StatusBadges';

interface OverviewPageProps {
  mission: Mission | null;
  onStartNewAssessment: () => void;
  onLaunchSampleDemo: () => void;
  onOpenPage: (page: 'analysis' | 'evidence' | 'priorities' | 'resources' | 'report') => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  mission,
  onStartNewAssessment,
  onLaunchSampleDemo,
  onOpenPage,
}) => {
  if (!mission) {
    return (
      <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-8 text-center">
        <p className="text-lg font-semibold text-[#F4F6F8]">No Active Mission Loaded</p>
        <p className="mt-2 text-sm text-[#B2C0D1]">
          Start a new assessment with field imagery or stage the prepared illustrative flood demo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onStartNewAssessment}
            className="inline-flex items-center gap-2 rounded-md bg-[#EAB83E] px-4 py-2 text-sm font-semibold text-[#111B2A] hover:bg-[#f1c453]"
          >
            <Play className="h-4 w-4" />
            Start New Assessment
          </button>
          <button
            type="button"
            onClick={onLaunchSampleDemo}
            className="inline-flex items-center gap-2 rounded-md border border-[#263C58] bg-[#162336] px-4 py-2 text-sm font-medium text-[#F4F6F8] hover:border-[#EAB83E]/50"
          >
            Load Illustrative Flood Mission
          </button>
        </div>
      </div>
    );
  }

  const urgentVerificationCount = mission.priorities.filter(
    (p) => p.highImpactUncertainFlag || p.verificationStatus === 'needs_verification'
  ).length;
  const georefCount = mission.detections.filter((d) => d.location !== null).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#263C58] bg-[#1B2B42] p-5 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[#F4F6F8]">
              {mission.name}
            </h1>
            {mission.isIllustrativeSample && <IllustrativeBadge />}
            <span className="rounded border border-[#263C58] bg-[#111B2A] px-2 py-0.5 font-mono-tech text-[11px] uppercase text-[#B2C0D1]">
              Disaster: {mission.disasterType}
            </span>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-[#B2C0D1]">
            {mission.disclaimer}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <AgentModeChip mode={mission.agentMode} />
            <span className="font-mono-tech text-[11px] text-[#7E90A6]">
              Region: {mission.regionLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartNewAssessment}
            className="inline-flex items-center gap-2 rounded-md bg-[#EAB83E] px-4 py-2.5 text-sm font-semibold text-[#111B2A] transition hover:bg-[#f2c657]"
          >
            <Play className="h-4 w-4" />
            Start New Assessment
          </button>
          <button
            type="button"
            onClick={() => onOpenPage('priorities')}
            className="inline-flex items-center gap-2 rounded-md border border-[#263C58] bg-[#162336] px-4 py-2.5 text-sm font-medium text-[#F4F6F8] hover:border-[#EAB83E]/60"
          >
            Open Priority Queue
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 4 Operational KPI Cards — Strictly grounded in observed mission data */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="flex items-center justify-between text-xs text-[#B2C0D1]">
            <span>Mission Processing Status</span>
            <Activity className="h-4 w-4 text-[#49B88A]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-lg font-semibold uppercase tracking-wide text-[#F4F6F8]">
              {mission.status}
            </span>
            <span className="font-mono-tech text-xs text-[#B2C0D1]">
              {mission.pipelineSteps.filter((s) => s.status === 'completed').length}/
              {mission.pipelineSteps.length} stages
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7E90A6]">
            Scenario: <span className="text-[#EAB83E]">{mission.activeScenario.replace(/_/g, ' ')}</span>
          </p>
        </div>

        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="flex items-center justify-between text-xs text-[#B2C0D1]">
            <span>Data Source & Telemetry</span>
            <Database className="h-4 w-4 text-[#5CA4EA]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-lg font-semibold text-[#F4F6F8]">
              {mission.dataSourceStatus.imageryCount} Img / {mission.dataSourceStatus.videoCount} Vid
            </span>
            <span className="font-mono-tech text-[11px] text-[#EAB83E]">
              {mission.dataSourceStatus.gnssTelemetryStatus.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7E90A6]">
            {mission.isIllustrativeSample
              ? 'Illustrative UAS imagery & GIS corridor overlays'
              : 'Uploaded media & user-supplied telemetry'}
          </p>
        </div>

        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="flex items-center justify-between text-xs text-[#B2C0D1]">
            <span>Detection & Georeferencing</span>
            <Compass className="h-4 w-4 text-[#EAB83E]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-lg font-semibold text-[#F4F6F8]">
              {mission.detections.length} Detections
            </span>
            <span className="font-mono-tech text-xs text-[#B2C0D1]">
              {georefCount} plotted
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7E90A6]">
            Mean est. error:{' '}
            <span className="font-mono-tech text-[#F4F6F8]">
              {mission.georeferenceSummary.estimatedMeanErrorMeters !== null
                ? `${mission.georeferenceSummary.estimatedMeanErrorMeters}m (unvalidated)`
                : 'N/A'}
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="flex items-center justify-between text-xs text-[#B2C0D1]">
            <span>Priority & Verification Queue</span>
            <AlertOctagon className="h-4 w-4 text-[#E35858]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-lg font-semibold text-[#F4F6F8]">
              {mission.priorities.length} Priority Zones
            </span>
            <span className="font-mono-tech text-xs text-[#EAB83E]">
              {urgentVerificationCount} need verify
            </span>
          </div>
          <p className="mt-2 text-xs text-[#7E90A6]">
            High-impact uncertain signals retained for confirmation
          </p>
        </div>
      </div>

      {/* Main Two-Column Operational Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Priority Summary Table */}
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#263C58] px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F6F8]">
                Priority Evidence Summary
              </h2>
              <p className="text-xs text-[#7E90A6]">
                {mission.isIllustrativeSample
                  ? 'Illustrative ranking — impact and confidence tracked separately'
                  : 'Deterministic zone ranking from uploaded evidence'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPage('priorities')}
              className="text-xs font-medium text-[#EAB83E] hover:underline"
            >
              Inspect Engine →
            </button>
          </div>

          {mission.priorities.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#B2C0D1]">
              No priority zones computed yet. Run the 7-stage pipeline on the Mission Analysis page.
            </div>
          ) : (
            <div className="divide-y divide-[#263C58]">
              {mission.priorities.map((pri) => (
                <div
                  key={pri.id}
                  className="flex flex-col gap-2 px-4 py-3 hover:bg-[#162336]/60 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tech text-xs font-semibold text-[#EAB83E]">
                        #{pri.rank}
                      </span>
                      <span className="text-sm font-medium text-[#F4F6F8]">
                        {pri.zoneName}
                      </span>
                      <PriorityCategoryBadge category={pri.category} />
                    </div>
                    <p className="line-clamp-1 text-xs text-[#B2C0D1]">
                      {pri.whatObserved}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right font-mono-tech text-[11px]">
                      <div className="text-[#F4F6F8]">
                        Impact: <strong>{pri.potentialImpactScore}</strong>
                      </div>
                      <div className="text-[#7E90A6]">
                        Conf: {pri.evidenceConfidenceScore}%
                      </div>
                    </div>
                    <VerificationBadge status={pri.verificationStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Mission Timeline */}
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#263C58] px-4 py-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#B2C0D1]" />
              <h2 className="text-sm font-semibold text-[#F4F6F8]">
                Mission Audit Timeline
              </h2>
            </div>
            <span className="font-mono-tech text-[11px] text-[#7E90A6]">
              {mission.timeline.length} events
            </span>
          </div>

          <div className="max-h-[340px] divide-y divide-[#263C58]/70 overflow-y-auto">
            {[...mission.timeline].reverse().map((evt) => (
              <div key={evt.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    {evt.title}
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#7E90A6]">
                    {evt.timestamp.slice(11, 19)}Z
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#B2C0D1]">{evt.detail}</p>
                <span className="mt-1 inline-block font-mono-tech text-[10px] text-[#7E90A6]">
                  Actor: {evt.actor}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-[#263C58] bg-[#162336] px-4 py-2.5 text-[11px] text-[#B2C0D1]">
            <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-[#49B88A]" />
            All numeric scores and coordinates originate from deterministic services, never fabricated by an LLM.
          </div>
        </div>
      </div>
    </div>
  );
};
