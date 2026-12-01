import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Eye,
  EyeOff,
  Maximize2,
  Search,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DamageAssessment,
  Detection,
  Mission,
  PriorityItem,
  VerificationStatus,
} from '@shared/types';
import { DisasterMap } from '../components/DisasterMap';
import {
  IllustrativeBadge,
  ProvenanceBadge,
  VerificationBadge,
} from '../components/StatusBadges';

interface EvidenceExplorerPageProps {
  mission: Mission | null;
  selectedDetectionId: string | null;
  onSelectDetection: (detectionId: string) => void;
}

type EvidenceTypeFilter =
  | 'all'
  | 'people'
  | 'vehicles'
  | 'buildings'
  | 'corridors';

type SortMode = 'default' | 'priority' | 'severity' | 'confidence';

const SEVERITY_ORDER: Record<DamageAssessment['severity'], number> = {
  severe: 4,
  uncertain: 3,
  moderate: 2,
  minor: 1,
  none: 0,
};

function matchesTypeFilter(
  det: Detection,
  filter: EvidenceTypeFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'people') {
    return (
      det.objectClass === 'stranded_person' ||
      det.objectClass === 'rooftop_shelter_signal'
    );
  }
  if (filter === 'vehicles') {
    return det.objectClass === 'submerged_vehicle';
  }
  if (filter === 'buildings') {
    return (
      det.objectClass === 'flooded_structure' ||
      det.objectClass === 'critical_facility'
    );
  }
  if (filter === 'corridors') {
    return (
      det.objectClass === 'damaged_bridge' ||
      det.objectClass === 'blocked_road' ||
      det.objectClass === 'debris_obstruction'
    );
  }
  return true;
}

export const EvidenceExplorerPage: React.FC<EvidenceExplorerPageProps> = ({
  mission,
  selectedDetectionId,
  onSelectDetection,
}) => {
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<EvidenceTypeFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<
    'all' | DamageAssessment['severity']
  >('all');
  const [verificationFilter, setVerificationFilter] = useState<
    'all' | VerificationStatus
  >('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');

  const detections = mission?.detections ?? [];

  const priorityByZone = useMemo(() => {
    const map = new Map<string, PriorityItem>();
    for (const p of mission?.priorities ?? []) {
      map.set(p.zoneId, p);
    }
    return map;
  }, [mission?.priorities]);

  const filteredDetections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = detections.filter((det) => {
      if (!matchesTypeFilter(det, typeFilter)) return false;
      if (
        severityFilter !== 'all' &&
        det.damageAssessment.severity !== severityFilter
      ) {
        return false;
      }
      const linkedPri = priorityByZone.get(det.zoneId);
      const verStatus: VerificationStatus =
        linkedPri?.verificationStatus ?? 'unverified';
      if (verificationFilter !== 'all' && verStatus !== verificationFilter) {
        return false;
      }
      if (q) {
        const hay = `${det.id} ${det.label} ${det.objectClass} ${det.sourceInfo}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'priority') {
      return [...list].sort((a, b) => {
        const ra = priorityByZone.get(a.zoneId)?.rank ?? 999;
        const rb = priorityByZone.get(b.zoneId)?.rank ?? 999;
        return ra - rb;
      });
    }
    if (sortMode === 'severity') {
      return [...list].sort(
        (a, b) =>
          SEVERITY_ORDER[b.damageAssessment.severity] -
          SEVERITY_ORDER[a.damageAssessment.severity]
      );
    }
    if (sortMode === 'confidence') {
      return [...list].sort((a, b) => b.confidence - a.confidence);
    }
    return list;
  }, [
    detections,
    typeFilter,
    severityFilter,
    verificationFilter,
    searchQuery,
    sortMode,
    priorityByZone,
  ]);

  const activeDetection: Detection | null = useMemo(() => {
    if (filteredDetections.length > 0) {
      return (
        filteredDetections.find((d) => d.id === selectedDetectionId) ??
        filteredDetections[0]
      );
    }
    if (detections.length === 0) return null;
    return (
      detections.find((d) => d.id === selectedDetectionId) ?? detections[0]
    );
  }, [filteredDetections, detections, selectedDetectionId]);

  const activePriority = useMemo(() => {
    if (!activeDetection) return null;
    return priorityByZone.get(activeDetection.zoneId) ?? null;
  }, [activeDetection, priorityByZone]);

  const activeMedia = useMemo(() => {
    if (!mission || !activeDetection) return mission?.media[0] ?? null;
    return (
      mission.media.find((m) => m.id === activeDetection.mediaId) ??
      mission.media[0] ??
      null
    );
  }, [mission, activeDetection]);

  const mediaDetections = useMemo(() => {
    if (!activeMedia) return [];
    return detections.filter((d) => d.mediaId === activeMedia.id);
  }, [detections, activeMedia]);

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setSeverityFilter('all');
    setVerificationFilter('all');
    setSortMode('default');
  };

  if (!mission || detections.length === 0) {
    return (
      <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-8 text-center">
        <p className="text-base font-semibold text-[#F4F6F8]">
          No Detection Evidence Available
        </p>
        <p className="mt-1 text-xs text-[#B2C0D1]">
          No mission analysis results are currently loaded. Run the pipeline on the Mission Analysis page to inspect imagery, bounding boxes, and georeferenced markers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#263C58] bg-[#1B2B42] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base font-semibold text-[#F4F6F8]">
            Evidence Explorer
          </h1>
          {mission.isIllustrativeSample ? (
            <IllustrativeBadge label="ILLUSTRATIVE DEMO DATA" />
          ) : (
            <span className="rounded border border-[#49B88A]/40 bg-[#49B88A]/15 px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#7DD6B1]">
              ANALYZED MISSION DATA
            </span>
          )}
          <span className="font-mono-tech text-xs text-[#B2C0D1]">
            Showing {filteredDetections.length} of {detections.length} detections
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAnnotations((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition ${
              showAnnotations
                ? 'border-[#EAB83E]/60 bg-[#EAB83E]/15 text-[#EAB83E]'
                : 'border-[#263C58] bg-[#162336] text-[#B2C0D1]'
            }`}
          >
            {showAnnotations ? (
              <>
                <Eye className="h-3.5 w-3.5" /> Annotated View (Boxes ON)
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" /> Original Image (Boxes OFF)
              </>
            )}
          </button>

          <div className="inline-flex items-center rounded border border-[#263C58] bg-[#162336]">
            <button
              type="button"
              aria-label="Zoom out image"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              className="px-2 py-1.5 text-[#B2C0D1] hover:text-[#F4F6F8]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="border-x border-[#263C58] px-2 font-mono-tech text-[11px] text-[#F4F6F8]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in image"
              onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
              className="px-2 py-1.5 text-[#B2C0D1] hover:text-[#F4F6F8]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => setZoom(1)}
              className="border-l border-[#263C58] px-2 py-1.5 text-[#B2C0D1] hover:text-[#F4F6F8]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter, Search & Sort Controls */}
      <div className="grid gap-2.5 rounded-lg border border-[#263C58] bg-[#1B2B42] p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#7E90A6]" />
          <input
            type="search"
            aria-label="Search evidence by label or ID"
            placeholder="Search label or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded border border-[#263C58] bg-[#111B2A] py-1.5 pl-8 pr-2.5 text-xs text-[#F4F6F8] placeholder:text-[#7E90A6] focus:border-[#EAB83E] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by evidence type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as EvidenceTypeFilter)}
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Evidence Types</option>
          <option value="people">People / Distress Signals</option>
          <option value="vehicles">Vehicles</option>
          <option value="buildings">Buildings & Facilities</option>
          <option value="corridors">Roads, Bridges & Debris</option>
        </select>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) =>
            setSeverityFilter(e.target.value as 'all' | DamageAssessment['severity'])
          }
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Severities</option>
          <option value="severe">Severe</option>
          <option value="uncertain">Uncertain</option>
          <option value="moderate">Moderate</option>
          <option value="minor">Minor</option>
          <option value="none">None</option>
        </select>

        <select
          aria-label="Filter by verification status"
          value={verificationFilter}
          onChange={(e) =>
            setVerificationFilter(e.target.value as 'all' | VerificationStatus)
          }
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Verification Statuses</option>
          <option value="needs_verification">Needs Verification</option>
          <option value="verified">Field Verified</option>
          <option value="unverified">Unverified</option>
          <option value="dismissed">Dismissed</option>
        </select>

        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-[#7E90A6]" />
          <select
            aria-label="Sort evidence"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="w-full rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
          >
            <option value="default">Sort: Mission Order</option>
            <option value="priority" disabled={mission.priorities.length === 0}>
              Sort: Priority Rank
            </option>
            <option value="severity">Sort: Severity</option>
            <option value="confidence">Sort: Confidence</option>
          </select>
        </div>
      </div>

      {/* Main Split: Imagery Viewer + Synchronized Map */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Imagery + Bounding Box Overlay + Filtered Detection List */}
        <div className="space-y-3 lg:col-span-6">
          <div className="overflow-hidden rounded-lg border border-[#263C58] bg-[#0D1624]">
            <div className="flex items-center justify-between border-b border-[#263C58] bg-[#162336] px-3 py-2 text-xs">
              <span className="font-mono-tech text-[#F4F6F8]">
                {activeMedia?.filename}
              </span>
              <span className="text-[#7E90A6]">{activeMedia?.sourceLabel}</span>
            </div>

            <div className="relative max-h-[400px] overflow-auto bg-[#0B131F]">
              {activeMedia?.mediaType === 'video' ? (
                <video
                  src={activeMedia.url}
                  controls
                  className="w-full object-contain"
                />
              ) : (
                <div
                  className="relative origin-top-left transition-transform duration-150"
                  style={{
                    width: `${zoom * 100}%`,
                  }}
                >
                  <img
                    src={activeMedia?.url}
                    alt={activeMedia?.filename ?? 'Disaster assessment frame'}
                    className="block h-auto w-full select-none"
                  />

                  {/* Crisp Bounding Box Overlays */}
                  {showAnnotations &&
                    mediaDetections.map((det) => {
                      const isSel = det.id === activeDetection?.id;
                      const strokeColor =
                        det.damageAssessment.severity === 'severe'
                          ? '#E35858'
                          : det.damageAssessment.severity === 'uncertain'
                          ? '#EAB83E'
                          : '#49B88A';

                      return (
                        <button
                          key={det.id}
                          type="button"
                          onClick={() => onSelectDetection(det.id)}
                          aria-label={`Select detection ${det.label}`}
                          className="absolute text-left focus:outline-none"
                          style={{
                            left: `${det.bbox.x * 100}%`,
                            top: `${det.bbox.y * 100}%`,
                            width: `${det.bbox.width * 100}%`,
                            height: `${det.bbox.height * 100}%`,
                            border: `${isSel ? 3 : 2}px solid ${strokeColor}`,
                            backgroundColor: isSel
                              ? 'rgba(234, 184, 62, 0.14)'
                              : 'transparent',
                            boxShadow: isSel
                              ? '0 0 0 2px rgba(244,246,248,0.8)'
                              : 'none',
                          }}
                        >
                          <span
                            className="absolute -top-6 left-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#111B2A]"
                            style={{ backgroundColor: strokeColor }}
                          >
                            {det.objectClass.replace(/_/g, ' ')} •{' '}
                            {Math.round(det.confidence * 100)}%
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            {activeMedia?.notes && (
              <div className="border-t border-[#263C58] bg-[#162336] px-3 py-2 text-xs text-[#B2C0D1]">
                {activeMedia.notes}
              </div>
            )}
          </div>

          {/* Filtered Detection Selector Strip */}
          <div className="rounded-lg border border-[#263C58] bg-[#1B2B42]">
            <div className="flex items-center justify-between border-b border-[#263C58] px-3 py-2 text-xs font-semibold text-[#F4F6F8]">
              <span>Detected Evidence ({filteredDetections.length})</span>
              {(searchQuery ||
                typeFilter !== 'all' ||
                severityFilter !== 'all' ||
                verificationFilter !== 'all') && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-normal text-[#EAB83E] hover:underline"
                >
                  Reset Filters
                </button>
              )}
            </div>

            {filteredDetections.length === 0 ? (
              <div className="p-5 text-center text-xs text-[#B2C0D1]">
                No evidence items match the active filters.
              </div>
            ) : (
              <div className="max-h-60 divide-y divide-[#263C58] overflow-y-auto">
                {filteredDetections.map((det) => {
                  const selected = det.id === activeDetection?.id;
                  const pri = priorityByZone.get(det.zoneId);
                  return (
                    <button
                      key={det.id}
                      type="button"
                      onClick={() => onSelectDetection(det.id)}
                      className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition ${
                        selected
                          ? 'bg-[#263C58] text-[#F4F6F8]'
                          : 'text-[#B2C0D1] hover:bg-[#162336]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tech text-[11px] text-[#EAB83E]">
                            {det.id}
                          </span>
                          <span className="truncate text-xs font-medium text-[#F4F6F8]">
                            {det.label}
                          </span>
                          {pri && (
                            <span className="rounded bg-[#111B2A] px-1.5 py-0.5 font-mono-tech text-[10px] text-[#EAB83E]">
                              P#{pri.rank}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono-tech text-[10px] text-[#7E90A6]">
                          {det.objectClass} • {det.damageAssessment.severity.toUpperCase()} •{' '}
                          {det.location
                            ? `${det.location.lat.toFixed(4)}, ${det.location.lon.toFixed(4)}`
                            : 'Location Unavailable'}
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-[#111B2A] px-2 py-0.5 font-mono-tech text-xs text-[#F4F6F8]">
                        {Math.round(det.confidence * 100)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Synchronized Map + Selected Evidence Detail Panel */}
        <div className="space-y-4 lg:col-span-6">
          <DisasterMap
            detections={detections}
            zones={mission.zones}
            priorities={mission.priorities}
            resources={mission.resources}
            selectedDetectionId={activeDetection?.id}
            selectedZoneId={activeDetection?.zoneId}
            onSelectDetection={(det) => onSelectDetection(det.id)}
            heightClass="h-[320px]"
          />

          {activeDetection && (
            <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#263C58] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-xs font-semibold text-[#EAB83E]">
                      {activeDetection.id}
                    </span>
                    <h2 className="text-sm font-semibold text-[#F4F6F8]">
                      {activeDetection.label}
                    </h2>
                  </div>
                  <p className="mt-1 font-mono-tech text-[11px] text-[#7E90A6]">
                    Source: {activeDetection.sourceInfo} • Timestamp:{' '}
                    {activeDetection.timestamp}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {activePriority && (
                    <VerificationBadge status={activePriority.verificationStatus} />
                  )}
                  <ProvenanceBadge
                    provenance={
                      activeDetection.location?.provenance ?? 'unavailable'
                    }
                    quality={activeDetection.location?.quality}
                    errorMeters={activeDetection.location?.estimatedErrorMeters}
                  />
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded bg-[#162336] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#7E90A6]">
                    Evidence Telemetry
                  </div>
                  <dl className="mt-1.5 space-y-1 font-mono-tech text-xs">
                    <div className="flex justify-between">
                      <dt className="text-[#B2C0D1]">Evidence Type:</dt>
                      <dd className="text-[#F4F6F8]">{activeDetection.objectClass}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#B2C0D1]">Confidence:</dt>
                      <dd className="text-[#EAB83E]">
                        {Math.round(activeDetection.confidence * 100)}%
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#B2C0D1]">Coordinates:</dt>
                      <dd className="text-[#F4F6F8]">
                        {activeDetection.location
                          ? `${activeDetection.location.lat.toFixed(5)}, ${activeDetection.location.lon.toFixed(5)}`
                          : 'Unavailable'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#B2C0D1]">Validated:</dt>
                      <dd className="text-[#EAB83E]">
                        {activeDetection.location?.validated
                          ? 'Yes (GCP)'
                          : 'Unvalidated'}
                      </dd>
                    </div>
                  </dl>
                  {activeDetection.location && (
                    <p className="mt-2 text-[11px] text-[#7E90A6]">
                      {activeDetection.location.methodNote}
                    </p>
                  )}
                </div>

                <div className="rounded bg-[#162336] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-[#7E90A6]">
                      Damage / Condition
                    </span>
                    <span className="rounded bg-[#111B2A] px-2 py-0.5 font-mono-tech text-[10px] uppercase text-[#EAB83E]">
                      Severity: {activeDetection.damageAssessment.severity}
                    </span>
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[#B2C0D1]">
                    {activeDetection.damageAssessment.indicators.map((ind, i) => (
                      <li key={i}>{ind}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Why it matters for response */}
              <div className="mt-3 rounded border border-[#263C58] bg-[#162336] p-3 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                  Why It Matters for Response
                </div>
                <p className="mt-1 text-[#F4F6F8]">
                  {activePriority
                    ? activePriority.whyItMatters
                    : 'Not yet mapped to a prioritized response zone.'}
                </p>
                {activePriority?.spatialContextSummary && (
                  <p className="mt-1 font-mono-tech text-[11px] text-[#B2C0D1]">
                    Spatial Context: {activePriority.spatialContextSummary}
                  </p>
                )}
              </div>

              {/* Uncertainty & Claim Guard */}
              <div className="mt-3 space-y-2 rounded border border-[#EAB83E]/30 bg-[#EAB83E]/10 p-3 text-xs">
                <div className="flex items-start gap-2 text-[#F7D174]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <strong>Uncertainty:</strong>{' '}
                    {activeDetection.damageAssessment.uncertaintyNote}
                  </div>
                </div>
                <div className="flex items-start gap-2 text-[#B2C0D1]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E35858]" />
                  <div>
                    <strong>Evidence Guardrail:</strong>{' '}
                    {activeDetection.damageAssessment.claimGuard}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
