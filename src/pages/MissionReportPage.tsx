import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import type { Mission } from '@shared/types';
import { missionToCsv, missionToGeoJson } from '../../server/services/exportService';
import {
  IllustrativeBadge,
  PriorityCategoryBadge,
  VerificationBadge,
} from '../components/StatusBadges';

interface MissionReportPageProps {
  mission: Mission | null;
}

type SectionKey =
  | 'executive'
  | 'overview'
  | 'ai_analysis'
  | 'evidence'
  | 'priorities'
  | 'resources'
  | 'geographic'
  | 'limitations'
  | 'next_steps';

const REPORT_SECTIONS: Array<{ key: SectionKey; label: string }> = [
  { key: 'executive', label: 'Executive Summary' },
  { key: 'overview', label: 'Mission Overview' },
  { key: 'ai_analysis', label: 'AI Analysis Summary' },
  { key: 'evidence', label: 'Evidence Register' },
  { key: 'priorities', label: 'Priority Assessment' },
  { key: 'resources', label: 'Resource Recommendations' },
  { key: 'geographic', label: 'Geographic Overview' },
  { key: 'limitations', label: 'Unverified & Limitations' },
  { key: 'next_steps', label: 'Recommended Next Steps' },
];

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const MissionReportPage: React.FC<MissionReportPageProps> = ({ mission }) => {
  const [visibleSections, setVisibleSections] = useState<Record<SectionKey, boolean>>({
    executive: true,
    overview: true,
    ai_analysis: true,
    evidence: true,
    priorities: true,
    resources: true,
    geographic: true,
    limitations: true,
    next_steps: true,
  });
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const generatedTimestamp = useMemo(() => new Date().toISOString(), []);

  const priorityDistribution = useMemo(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const p of mission?.priorities ?? []) {
      if (p.compositePriorityScore >= 80) counts.critical += 1;
      else if (p.compositePriorityScore >= 65) counts.high += 1;
      else if (p.compositePriorityScore >= 45) counts.medium += 1;
      else counts.low += 1;
    }
    return counts;
  }, [mission?.priorities]);

  const geojsonPreview = useMemo(() => {
    if (!mission) return null;
    return missionToGeoJson(mission);
  }, [mission]);

  if (!mission) {
    return (
      <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-8 text-center text-sm text-[#B2C0D1]">
        Load or analyze a mission to generate an operational report and exports.
      </div>
    );
  }

  const toggleSection = (key: SectionKey) => {
    setVisibleSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const approvedResponses = mission.responseOptions.filter(
    (r) => r.reviewStatus === 'approved'
  );
  const pendingResponses = mission.responseOptions.filter(
    (r) => !r.reviewStatus || r.reviewStatus === 'pending_review'
  );
  const unresolvedPriorities = mission.priorities.filter(
    (p) => p.verificationStatus !== 'verified' && p.verificationStatus !== 'dismissed'
  );
  const assignedResources = mission.resources.filter((r) => r.assignedZoneId !== null);

  const handleExportCsv = () => {
    setExportError(null);
    try {
      const csv = missionToCsv(mission);
      triggerDownload(
        csv,
        `rescuelens-${mission.id}-${mission.activeScenario}.csv`,
        'text/csv;charset=utf-8'
      );
      setExportStatus(`Exported CSV (${mission.priorities.length} priority rows).`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const handleExportGeoJson = () => {
    setExportError(null);
    try {
      const geojson = missionToGeoJson(mission);
      triggerDownload(
        JSON.stringify(geojson, null, 2),
        `rescuelens-${mission.id}-${mission.activeScenario}.geojson`,
        'application/geo+json;charset=utf-8'
      );
      setExportStatus(
        `Exported GeoJSON (${geojson.features.length} features; ${geojson.metadata.omittedUngeoreferencedDetections} un-georeferenced detection(s) skipped).`
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'GeoJSON export failed.');
    }
  };

  const handleExportJson = () => {
    setExportError(null);
    try {
      const reportPayload = {
        reportGeneratedAt: new Date().toISOString(),
        reportVersion: '1.0',
        isIllustrativeSample: mission.isIllustrativeSample,
        disclaimer: mission.disclaimer,
        priorityDistribution,
        resourceSummary: {
          totalSampleUnits: mission.resources.length,
          simulatedAssignments: assignedResources.length,
          approvedRecommendations: approvedResponses.length,
          pendingReviewRecommendations: pendingResponses.length,
        },
        mission,
      };
      triggerDownload(
        JSON.stringify(reportPayload, null, 2),
        `rescuelens-${mission.id}-report.json`,
        'application/json;charset=utf-8'
      );
      setExportStatus('Exported structured mission report JSON.');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'JSON export failed.');
    }
  };

  const handlePrintPdf = () => {
    setExportError(null);
    setExportStatus('Opened browser Print / Save as PDF view.');
    window.print();
  };

  return (
    <div className="print-report space-y-5">
      {/* Header & Export Controls */}
      <div className="no-print flex flex-col justify-between gap-4 rounded-lg border border-[#263C58] bg-[#1B2B42] p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-[#F4F6F8]">
              Mission Report & Exports
            </h1>
            {mission.isIllustrativeSample ? (
              <IllustrativeBadge label="ILLUSTRATIVE SAMPLE REPORT" />
            ) : (
              <span className="rounded border border-[#49B88A]/40 bg-[#49B88A]/15 px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#7DD6B1]">
                ANALYZED MISSION
              </span>
            )}
          </div>
          <p className="mt-1 font-mono-tech text-xs text-[#B2C0D1]">
            ID: {mission.id} • Generated: {generatedTimestamp.slice(0, 19)}Z • Scenario:{' '}
            {mission.activeScenario.replace(/_/g, ' ')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#EAB83E]/60 bg-[#EAB83E]/15 px-3 py-2 text-xs font-semibold text-[#EAB83E] hover:bg-[#EAB83E]/25"
          >
            <Printer className="h-4 w-4" />
            Export PDF / Print
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#EAB83E] px-3 py-2 text-xs font-semibold text-[#111B2A] hover:bg-[#f2c657]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportGeoJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#5CA4EA]/60 bg-[#5CA4EA]/15 px-3 py-2 text-xs font-semibold text-[#90C4F4] hover:bg-[#5CA4EA]/25"
          >
            <FileJson className="h-4 w-4" />
            Export GeoJSON
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#263C58] bg-[#162336] px-3 py-2 text-xs font-medium text-[#F4F6F8] hover:border-[#EAB83E]/50"
          >
            <FileCode2 className="h-4 w-4" />
            Export JSON
          </button>
        </div>
      </div>

      {exportStatus && (
        <div
          role="status"
          className="no-print flex items-center gap-2 rounded-md border border-[#49B88A]/50 bg-[#49B88A]/15 px-4 py-2 text-xs text-[#7DD6B1]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{exportStatus}</span>
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="no-print flex items-center gap-2 rounded-md border border-[#E35858]/50 bg-[#E35858]/15 px-4 py-2 text-xs text-[#F69292]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Report Section Selector */}
      <div className="no-print rounded-lg border border-[#263C58] bg-[#1B2B42] p-3.5">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#7E90A6]">
          Report Preview Sections (Included in PDF/Print)
        </div>
        <div className="flex flex-wrap gap-2">
          {REPORT_SECTIONS.map((sec) => {
            const active = visibleSections[sec.key];
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => toggleSection(sec.key)}
                className={`rounded border px-2.5 py-1 text-xs transition ${
                  active
                    ? 'border-[#EAB83E]/60 bg-[#263C58] text-[#F4F6F8]'
                    : 'border-[#263C58] bg-[#111B2A] text-[#7E90A6]'
                }`}
              >
                {active ? '✓ ' : ''}
                {sec.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Report Dashboard Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="text-[11px] text-[#7E90A6]">Priority Distribution</div>
          <div className="mt-1.5 flex flex-wrap gap-2 font-mono-tech text-xs">
            <span className="text-[#E35858]">CRIT: {priorityDistribution.critical}</span>
            <span className="text-[#EAB83E]">HIGH: {priorityDistribution.high}</span>
            <span className="text-[#5CA4EA]">MED: {priorityDistribution.medium}</span>
            <span className="text-[#49B88A]">LOW: {priorityDistribution.low}</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="text-[11px] text-[#7E90A6]">Evidence & Detections</div>
          <div className="mt-1 font-mono-tech text-base font-semibold text-[#F4F6F8]">
            {mission.detections.length} Detections
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            {mission.media.length} media source(s)
          </div>
        </div>
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="text-[11px] text-[#7E90A6]">Resource Planning Status</div>
          <div className="mt-1 font-mono-tech text-base font-semibold text-[#49B88A]">
            {approvedResponses.length} Approved / {pendingResponses.length} Pending
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            {assignedResources.length} simulated unit staging(s)
          </div>
        </div>
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
          <div className="text-[11px] text-[#7E90A6]">Unresolved Verifications</div>
          <div className="mt-1 font-mono-tech text-base font-semibold text-[#EAB83E]">
            {unresolvedPriorities.length} Zone(s)
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            GeoJSON skips {geojsonPreview?.metadata.omittedUngeoreferencedDetections ?? 0} un-georef
          </div>
        </div>
      </div>

      {/* Print Header (only visible on print/PDF) */}
      <div className="hidden border-b pb-3 print:block">
        <h1 className="text-xl font-bold">RescueLens — Operational Mission Report</h1>
        <p className="text-xs">
          {mission.name} ({mission.id}) • Generated {generatedTimestamp} •{' '}
          {mission.isIllustrativeSample ? 'ILLUSTRATIVE SAMPLE DATA' : 'ANALYZED MISSION'}
        </p>
      </div>

      {/* 1. Executive Summary & 2. Mission Overview */}
      {(visibleSections.executive || visibleSections.overview) && (
        <div className="grid gap-5 lg:grid-cols-12">
          {visibleSections.executive && (
            <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5 lg:col-span-6">
              <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
                1. Executive Summary
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-[#B2C0D1]">
                {mission.disclaimer}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#F4F6F8]">
                Assessment processed <strong>{mission.media.length}</strong> media asset(s) under disaster profile{' '}
                <strong className="uppercase">{mission.disasterType}</strong>, yielding{' '}
                <strong>{mission.detections.length}</strong> structured detections across{' '}
                <strong>{mission.priorities.length}</strong> prioritized zones.{' '}
                {unresolvedPriorities.length} zone(s) still require field verification.
              </p>
            </section>
          )}

          {visibleSections.overview && (
            <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5 lg:col-span-6">
              <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
                2. Mission Overview & Data Sources
              </h2>
              <dl className="mt-3 space-y-1.5 font-mono-tech text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">Mission Name:</dt>
                  <dd className="text-[#F4F6F8]">{mission.name}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">Disaster Profile:</dt>
                  <dd className="uppercase text-[#F4F6F8]">{mission.disasterType}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">Media Inputs:</dt>
                  <dd className="text-[#F4F6F8]">
                    {mission.dataSourceStatus.imageryCount} images,{' '}
                    {mission.dataSourceStatus.videoCount} videos
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">GNSS Telemetry:</dt>
                  <dd className="text-[#EAB83E]">
                    {mission.dataSourceStatus.gnssTelemetryStatus}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">Active Scenario:</dt>
                  <dd className="text-[#F4F6F8]">{mission.activeScenario}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      )}

      {/* 3. AI Analysis Summary */}
      {visibleSections.ai_analysis && (
        <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5">
          <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
            3. AI & Multi-Agent Analysis Summary ({mission.agentMode.replace(/_/g, ' ')})
          </h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {mission.pipelineSteps.map((step) => (
              <div
                key={step.stepKey}
                className="rounded border border-[#263C58] bg-[#162336] p-3 text-xs"
              >
                <div className="flex items-center justify-between font-mono-tech text-[11px]">
                  <span className="font-semibold text-[#F4F6F8]">{step.label}</span>
                  <span className="uppercase text-[#49B88A]">{step.status}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#B2C0D1]">{step.summary}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Evidence Register */}
      {visibleSections.evidence && (
        <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5">
          <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
            4. Evidence Register ({mission.detections.length})
          </h2>
          {mission.detections.length === 0 ? (
            <p className="mt-3 text-xs text-[#B2C0D1]">
              No detections recorded for this mission.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#263C58] font-mono-tech text-[11px] text-[#7E90A6]">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Detection</th>
                    <th className="py-2 pr-3">Conf.</th>
                    <th className="py-2 pr-3">Damage</th>
                    <th className="py-2 pr-3">Coordinates / Provenance</th>
                    <th className="py-2">Evidence Guardrail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263C58]/60">
                  {mission.detections.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3 font-mono-tech text-[#EAB83E]">{d.id}</td>
                      <td className="py-2.5 pr-3 font-medium text-[#F4F6F8]">{d.label}</td>
                      <td className="py-2.5 pr-3 font-mono-tech text-[#B2C0D1]">
                        {Math.round(d.confidence * 100)}%
                      </td>
                      <td className="py-2.5 pr-3 font-mono-tech uppercase text-[#EAB83E]">
                        {d.damageAssessment.severity}
                      </td>
                      <td className="py-2.5 pr-3 font-mono-tech text-[11px] text-[#B2C0D1]">
                        {d.location
                          ? `${d.location.lat.toFixed(5)}, ${d.location.lon.toFixed(5)} (${d.location.provenance})`
                          : 'Unavailable'}
                      </td>
                      <td className="py-2.5 text-[#B2C0D1]">{d.damageAssessment.claimGuard}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 5. Priority Assessment */}
      {visibleSections.priorities && (
        <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5">
          <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
            5. Priority Assessment ({mission.priorities.length})
          </h2>
          {mission.priorities.length === 0 ? (
            <p className="mt-3 text-xs text-[#B2C0D1]">
              No priority rankings generated yet.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {mission.priorities.map((pri) => (
                <div
                  key={pri.id}
                  className="rounded border border-[#263C58] bg-[#162336] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tech font-bold text-[#EAB83E]">
                        #{pri.rank} (Score {pri.compositePriorityScore})
                      </span>
                      <span className="font-semibold text-[#F4F6F8]">{pri.zoneName}</span>
                      <PriorityCategoryBadge category={pri.category} />
                    </div>
                    <div className="flex items-center gap-3 font-mono-tech text-[11px]">
                      <span>Impact {pri.potentialImpactScore}</span>
                      <span>Conf {pri.evidenceConfidenceScore}%</span>
                      <VerificationBadge status={pri.verificationStatus} />
                    </div>
                  </div>
                  <p className="mt-2 text-[#B2C0D1]">{pri.whyItMatters}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 6. Resource Recommendations */}
      {visibleSections.resources && (
        <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5">
          <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
            6. Human-Reviewed Resource Recommendations
          </h2>
          {mission.responseOptions.length === 0 ? (
            <p className="mt-3 text-xs text-[#B2C0D1]">
              No response recommendations generated yet.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {mission.responseOptions.map((opt) => (
                <div
                  key={opt.id}
                  className="rounded border border-[#263C58] bg-[#162336] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#F4F6F8]">{opt.title}</span>
                    <span className="font-mono-tech text-[11px] uppercase text-[#EAB83E]">
                      Review: {(opt.reviewStatus ?? 'pending_review').replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-[#B2C0D1]">{opt.routeNotes}</p>
                  {opt.humanNotes && (
                    <p className="mt-1 text-[#90C4F4]">
                      <strong>Planner Note:</strong> {opt.humanNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 7. Geographic Overview & 8. Limitations */}
      {(visibleSections.geographic || visibleSections.limitations) && (
        <div className="grid gap-5 lg:grid-cols-12">
          {visibleSections.geographic && (
            <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5 lg:col-span-6">
              <div className="flex items-center justify-between border-b border-[#263C58] pb-2">
                <h2 className="text-sm font-semibold text-[#F4F6F8]">
                  7. Geographic Overview & 10m Error Target
                </h2>
                <Compass className="h-4 w-4 text-[#EAB83E]" />
              </div>
              <dl className="mt-3 space-y-1.5 font-mono-tech text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">Challenge Mean Error Target:</dt>
                  <dd className="text-[#F4F6F8]">
                    {mission.georeferenceSummary.targetMeanErrorMeters.toFixed(1)} m
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">Modeled Mean Error:</dt>
                  <dd className="text-[#EAB83E]">
                    {mission.georeferenceSummary.estimatedMeanErrorMeters !== null
                      ? `${mission.georeferenceSummary.estimatedMeanErrorMeters} m (Unvalidated)`
                      : 'Unavailable'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#7E90A6]">GeoJSON Features:</dt>
                  <dd className="text-[#F4F6F8]">
                    {geojsonPreview?.features.length ?? 0} plotted (
                    {geojsonPreview?.metadata.omittedUngeoreferencedDetections ?? 0} skipped)
                  </dd>
                </div>
              </dl>
              <p className="mt-3 rounded bg-[#162336] p-2.5 text-xs text-[#B2C0D1]">
                {mission.georeferenceSummary.evaluationNote}
              </p>
            </section>
          )}

          {visibleSections.limitations && (
            <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5 lg:col-span-6">
              <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
                8. Unverified Findings & Limitations
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs text-[#B2C0D1]">
                <li>
                  Unvalidated coordinate projections cannot replace field GPS / ground-control-point checks.
                </li>
                <li>
                  {mission.georeferenceSummary.unavailableCount} detection(s) lack GNSS/orientation metadata and are excluded from map/GeoJSON point output.
                </li>
                {unresolvedPriorities.map((p) => (
                  <li key={p.id}>
                    <strong>{p.zoneName}:</strong> {p.whatToVerify[0] ?? 'Requires field verification.'}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* 9. Recommended Next Steps */}
      {visibleSections.next_steps && (
        <section className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5">
          <h2 className="border-b border-[#263C58] pb-2 text-sm font-semibold text-[#F4F6F8]">
            9. Recommended Next Steps
          </h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs text-[#F4F6F8]">
            {mission.priorities.slice(0, 4).map((p) => (
              <li key={p.id}>
                <strong>{p.zoneName} (#{p.rank}):</strong> {p.suggestedResponse}
              </li>
            ))}
          </ol>
          <div className="no-print mt-4 flex items-center gap-2 text-xs text-[#7E90A6]">
            <Download className="h-3.5 w-3.5" />
            All exports (PDF/Print, CSV, GeoJSON, JSON) use live current mission state and never include fabricated records.
          </div>
        </section>
      )}
    </div>
  );
};
