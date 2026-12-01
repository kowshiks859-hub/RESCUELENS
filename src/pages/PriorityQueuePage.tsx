import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Eye,
  HelpCircle,
  Loader2,
  Sliders,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type {
  Mission,
  PriorityCategory,
  PriorityItem,
  ScenarioDefinition,
  ScenarioFactorId,
  VerificationStatus,
} from '@shared/types';
import {
  IllustrativeBadge,
  PriorityCategoryBadge,
  ProvenanceBadge,
  VerificationBadge,
} from '../components/StatusBadges';

interface PriorityQueuePageProps {
  mission: Mission | null;
  scenarios: ScenarioDefinition[];
  isBusy: boolean;
  onShiftScenario: (scenarioId: ScenarioFactorId) => Promise<void>;
  onUpdateVerification: (
    priorityId: string,
    status: VerificationStatus
  ) => Promise<void>;
  onInspectDetectionInExplorer: (detectionId: string) => void;
  onProceedToResources: () => void;
}

type UrgencyTier = 'critical' | 'high' | 'medium' | 'low';
type ConfidenceFilter = 'all' | 'high' | 'moderate' | 'low';
type SortOption = 'priority' | 'timestamp' | 'confidence';

function getUrgencyTier(compositeScore: number): {
  tier: UrgencyTier;
  label: string;
  cls: string;
} {
  if (compositeScore >= 80) {
    return {
      tier: 'critical',
      label: 'CRITICAL',
      cls: 'border-[#E35858]/60 bg-[#E35858]/20 text-[#F69292]',
    };
  }
  if (compositeScore >= 65) {
    return {
      tier: 'high',
      label: 'HIGH',
      cls: 'border-[#EAB83E]/60 bg-[#EAB83E]/20 text-[#F7D174]',
    };
  }
  if (compositeScore >= 45) {
    return {
      tier: 'medium',
      label: 'MEDIUM',
      cls: 'border-[#5CA4EA]/50 bg-[#5CA4EA]/15 text-[#90C4F4]',
    };
  }
  return {
    tier: 'low',
    label: 'LOW',
    cls: 'border-[#49B88A]/40 bg-[#49B88A]/15 text-[#7DD6B1]',
  };
}

export const PriorityQueuePage: React.FC<PriorityQueuePageProps> = ({
  mission,
  scenarios,
  isBusy,
  onShiftScenario,
  onUpdateVerification,
  onInspectDetectionInExplorer,
  onProceedToResources,
}) => {
  const [inspectedItem, setInspectedItem] = useState<PriorityItem | null>(null);
  const [tierFilter, setTierFilter] = useState<'all' | UrgencyTier>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PriorityCategory>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [sortBy, setSortBy] = useState<SortOption>('priority');

  const activeScenarioDef = useMemo(
    () => scenarios.find((s) => s.id === mission?.activeScenario) ?? scenarios[0],
    [scenarios, mission?.activeScenario]
  );

  const chartData = useMemo(
    () =>
      (mission?.priorities ?? []).map((p) => ({
        name: `#${p.rank} ${p.zoneName}`,
        confidence: p.evidenceConfidenceScore,
        impact: p.potentialImpactScore,
        composite: p.compositePriorityScore,
        flagged: p.highImpactUncertainFlag,
      })),
    [mission?.priorities]
  );

  const getLatestTimestamp = (pri: PriorityItem): string => {
    if (!mission) return '';
    const times = pri.detectionIds
      .map((id) => mission.detections.find((d) => d.id === id)?.timestamp ?? '')
      .filter(Boolean)
      .sort()
      .reverse();
    return times[0] ?? mission.updatedAt;
  };

  const filteredPriorities = useMemo(() => {
    const base = mission?.priorities ?? [];
    const filtered = base.filter((p) => {
      const { tier } = getUrgencyTier(p.compositePriorityScore);
      if (tierFilter !== 'all' && tier !== tierFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.verificationStatus !== statusFilter) return false;
      if (confidenceFilter === 'high' && p.evidenceConfidenceScore < 75) return false;
      if (
        confidenceFilter === 'moderate' &&
        (p.evidenceConfidenceScore < 55 || p.evidenceConfidenceScore >= 75)
      ) {
        return false;
      }
      if (confidenceFilter === 'low' && p.evidenceConfidenceScore >= 55) return false;
      return true;
    });

    if (sortBy === 'confidence') {
      return [...filtered].sort(
        (a, b) => b.evidenceConfidenceScore - a.evidenceConfidenceScore
      );
    }
    if (sortBy === 'timestamp') {
      return [...filtered].sort((a, b) =>
        getLatestTimestamp(b).localeCompare(getLatestTimestamp(a))
      );
    }
    return [...filtered].sort((a, b) => a.rank - b.rank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mission?.priorities,
    mission?.detections,
    tierFilter,
    categoryFilter,
    confidenceFilter,
    statusFilter,
    sortBy,
  ]);

  if (!mission || mission.priorities.length === 0) {
    return (
      <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-8 text-center">
        <p className="text-base font-semibold text-[#F4F6F8]">
          Priority Evidence Engine — Awaiting Assessment
        </p>
        <p className="mt-1 text-xs text-[#B2C0D1]">
          Run the pipeline on Mission Analysis to generate explainable priority rankings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Signature Header + Priority Shift Control + Proceed CTA */}
      <div className="rounded-lg border border-[#EAB83E]/40 bg-[#1B2B42] p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold uppercase tracking-wide text-[#F4F6F8]">
                Priority Evidence Engine
              </h1>
              {mission.isIllustrativeSample ? (
                <IllustrativeBadge />
              ) : (
                <span className="rounded border border-[#49B88A]/40 bg-[#49B88A]/15 px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#7DD6B1]">
                  ANALYZED MISSION
                </span>
              )}
              {isBusy && (
                <span className="inline-flex items-center gap-1 font-mono-tech text-xs text-[#EAB83E]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Recomputing...
                </span>
              )}
            </div>
            <p className="mt-1 max-w-2xl text-xs text-[#B2C0D1]">
              Deterministic ranking separates <strong>Potential Impact</strong> from{' '}
              <strong>Evidence Confidence</strong>. Missing information is flagged for verification rather than treated as proof of danger.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded border border-[#263C58] bg-[#162336] px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#EAB83E]">
                <Sliders className="h-3.5 w-3.5" />
                Active Scenario
              </div>
              <p className="mt-0.5 text-[11px] text-[#B2C0D1]">
                {activeScenarioDef?.shortLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={onProceedToResources}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#EAB83E] px-4 py-2.5 text-xs font-semibold text-[#111B2A] hover:bg-[#f2c657]"
            >
              Proceed to Resource Planning
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scenario Factor Buttons */}
        <div className="mt-4">
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#7E90A6]">
            Priority Shift Control — Toggle Scenario Factor to Recompute Ranking
          </div>
          <div className="flex flex-wrap gap-2">
            {scenarios.map((sc) => {
              const active = mission.activeScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onShiftScenario(sc.id)}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition ${
                    active
                      ? 'border-[#EAB83E] bg-[#EAB83E] font-semibold text-[#111B2A]'
                      : 'border-[#263C58] bg-[#162336] text-[#B2C0D1] hover:border-[#EAB83E]/60 hover:text-[#F4F6F8]'
                  }`}
                >
                  <div>{sc.shortLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filters & Sorting Bar */}
      <div className="grid gap-2.5 rounded-lg border border-[#263C58] bg-[#1B2B42] p-3 sm:grid-cols-2 lg:grid-cols-5">
        <select
          aria-label="Filter by priority level"
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as 'all' | UrgencyTier)}
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Priority Levels</option>
          <option value="critical">Critical (&ge;80)</option>
          <option value="high">High (65–79)</option>
          <option value="medium">Medium (45–64)</option>
          <option value="low">Low (&lt;45)</option>
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as 'all' | PriorityCategory)
          }
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Categories</option>
          <option value="immediate_life_safety">Immediate Life Safety</option>
          <option value="urgent_verification">Urgent Verification</option>
          <option value="critical_infrastructure">Critical Infrastructure</option>
          <option value="access_corridor">Access Corridor</option>
          <option value="monitor">Monitor</option>
        </select>

        <select
          aria-label="Filter by confidence"
          value={confidenceFilter}
          onChange={(e) => setConfidenceFilter(e.target.value as ConfidenceFilter)}
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Confidence Levels</option>
          <option value="high">High (&ge;75%)</option>
          <option value="moderate">Moderate (55–74%)</option>
          <option value="low">Low / Uncertain (&lt;55%)</option>
        </select>

        <select
          aria-label="Filter by verification status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | VerificationStatus)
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
            aria-label="Sort priority queue"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="w-full rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
          >
            <option value="priority">Sort: Priority Score</option>
            <option value="timestamp">Sort: Latest Timestamp</option>
            <option value="confidence">Sort: Evidence Confidence</option>
          </select>
        </div>
      </div>

      {/* Impact vs Confidence Matrix Chart + Scenario Delta Summary */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4 lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F4F6F8]">
                Impact vs. Evidence Confidence Matrix
              </h2>
              <p className="text-[11px] text-[#7E90A6]">
                Top-left amber zone = High-Impact / Low-Confidence (Verify Immediately)
              </p>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, bottom: 16, left: -12 }}>
                <CartesianGrid stroke="#263C58" strokeDasharray="3 3" />
                <ReferenceArea
                  x1={0}
                  x2={62}
                  y1={62}
                  y2={100}
                  fill="#EAB83E"
                  fillOpacity={0.1}
                />
                <XAxis
                  type="number"
                  dataKey="confidence"
                  name="Evidence Confidence"
                  domain={[0, 100]}
                  tick={{ fill: '#7E90A6', fontSize: 10 }}
                  label={{
                    value: 'Evidence Confidence (%)',
                    position: 'bottom',
                    offset: 0,
                    fill: '#7E90A6',
                    fontSize: 10,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="impact"
                  name="Potential Impact"
                  domain={[0, 100]}
                  tick={{ fill: '#7E90A6', fontSize: 10 }}
                  label={{
                    value: 'Potential Impact',
                    angle: -90,
                    position: 'insideLeft',
                    fill: '#7E90A6',
                    fontSize: 10,
                  }}
                />
                <ZAxis type="number" dataKey="composite" range={[90, 260]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#EAB83E' }}
                  contentStyle={{
                    backgroundColor: '#111B2A',
                    borderColor: '#263C58',
                    fontSize: '11px',
                    color: '#F4F6F8',
                  }}
                />
                <Scatter
                  name="Priority Zones"
                  data={chartData}
                  fill="#EAB83E"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-4 lg:col-span-7">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F4F6F8]">
            Rank Shift & Scoring Explanation ({activeScenarioDef?.label})
          </h2>
          <p className="mt-1 text-xs text-[#B2C0D1]">
            {activeScenarioDef?.description}
          </p>
          <div className="mt-3 space-y-2">
            {mission.priorities.map((pri) => (
              <div
                key={`sum-${pri.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#263C58] bg-[#162336] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech font-semibold text-[#EAB83E]">
                    #{pri.rank}
                  </span>
                  <span className="font-medium text-[#F4F6F8]">{pri.zoneName}</span>
                  {pri.rankDelta !== 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold ${
                        pri.rankDelta > 0
                          ? 'bg-[#E35858]/20 text-[#F69292]'
                          : 'bg-[#49B88A]/20 text-[#7DD6B1]'
                      }`}
                    >
                      {pri.rankDelta > 0 ? (
                        <>
                          <ArrowUpRight className="h-3 w-3" /> +{pri.rankDelta}
                        </>
                      ) : (
                        <>
                          <ArrowDownRight className="h-3 w-3" /> {pri.rankDelta}
                        </>
                      )}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#B2C0D1]">
                  {pri.scoreBreakdown.scenarioDeltaReason}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filtered Priority Cards */}
      {filteredPriorities.length === 0 ? (
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-8 text-center">
          <p className="text-sm font-semibold text-[#F4F6F8]">
            No priority items match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setTierFilter('all');
              setCategoryFilter('all');
              setConfidenceFilter('all');
              setStatusFilter('all');
            }}
            className="mt-3 rounded border border-[#EAB83E]/50 bg-[#162336] px-3 py-1.5 text-xs text-[#EAB83E] hover:bg-[#263C58]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPriorities.map((pri) => {
            const tier = getUrgencyTier(pri.compositePriorityScore);
            const primaryDet = mission.detections.find(
              (d) => d.id === pri.detectionIds[0]
            );
            const primaryMedia = primaryDet
              ? mission.media.find((m) => m.id === primaryDet.mediaId)
              : undefined;
            const latestTs = getLatestTimestamp(pri);

            return (
              <motion.article
                key={pri.id}
                layout
                transition={{ duration: 0.25 }}
                className={`rounded-lg border bg-[#1B2B42] p-5 ${
                  pri.highImpactUncertainFlag
                    ? 'border-[#EAB83E]/70'
                    : pri.rank === 1
                    ? 'border-[#E35858]/60'
                    : 'border-[#263C58]'
                }`}
              >
                {/* Card Header */}
                <div className="flex flex-col justify-between gap-3 border-b border-[#263C58] pb-3 lg:flex-row lg:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#111B2A] px-2.5 py-1 font-mono-tech text-sm font-bold text-[#EAB83E]">
                        #{pri.rank} • SCORE {pri.compositePriorityScore}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 font-mono-tech text-[11px] font-semibold ${tier.cls}`}
                      >
                        {tier.label}
                      </span>
                      {pri.rankDelta !== 0 && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 font-mono-tech text-xs font-semibold ${
                            pri.rankDelta > 0
                              ? 'bg-[#E35858]/20 text-[#F69292]'
                              : 'bg-[#49B88A]/20 text-[#7DD6B1]'
                          }`}
                        >
                          {pri.rankDelta > 0
                            ? `↑ Shifted +${pri.rankDelta}`
                            : `↓ Shifted ${pri.rankDelta}`}
                        </span>
                      )}
                      <h3 className="text-base font-semibold text-[#F4F6F8]">
                        {pri.zoneName}
                      </h3>
                      <PriorityCategoryBadge category={pri.category} />
                      <VerificationBadge status={pri.verificationStatus} />
                    </div>
                    {pri.highImpactUncertainFlag && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EAB83E]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        High-Impact / Uncertain Signal — Flagged for Verification (Not Ignored)
                      </div>
                    )}
                  </div>

                  {/* Separate Impact vs Confidence Score Meters + Direct Evidence Link */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-32">
                      <div className="flex justify-between font-mono-tech text-[11px]">
                        <span className="text-[#B2C0D1]">Impact</span>
                        <span className="font-semibold text-[#E35858]">
                          {pri.potentialImpactScore}/100
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[#111B2A]">
                        <div
                          className="h-full bg-[#E35858]"
                          style={{ width: `${pri.potentialImpactScore}%` }}
                        />
                      </div>
                    </div>

                    <div className="w-32">
                      <div className="flex justify-between font-mono-tech text-[11px]">
                        <span className="text-[#B2C0D1]">Confidence</span>
                        <span className="font-semibold text-[#5CA4EA]">
                          {pri.evidenceConfidenceScore}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[#111B2A]">
                        <div
                          className="h-full bg-[#5CA4EA]"
                          style={{ width: `${pri.evidenceConfidenceScore}%` }}
                        />
                      </div>
                    </div>

                    {primaryDet && (
                      <button
                        type="button"
                        onClick={() => onInspectDetectionInExplorer(primaryDet.id)}
                        className="inline-flex items-center gap-1.5 rounded border border-[#5CA4EA]/50 bg-[#5CA4EA]/15 px-3 py-1.5 text-xs font-medium text-[#90C4F4] hover:bg-[#5CA4EA]/25"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Open in Explorer
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setInspectedItem(pri)}
                      className="inline-flex items-center gap-1.5 rounded border border-[#EAB83E]/50 bg-[#162336] px-3 py-1.5 text-xs font-medium text-[#EAB83E] hover:bg-[#263C58]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Score Audit
                    </button>
                  </div>
                </div>

                {/* Inline Evidence Preview + Score Factor Strip */}
                <div className="mt-3 flex flex-col gap-3 rounded border border-[#263C58] bg-[#162336] p-3 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-3">
                    {primaryMedia && primaryMedia.mediaType === 'image' && (
                      <img
                        src={primaryMedia.url}
                        alt={primaryDet?.label ?? pri.zoneName}
                        className="h-14 w-20 shrink-0 rounded border border-[#263C58] object-cover"
                      />
                    )}
                    <div className="text-xs">
                      <div className="font-medium text-[#F4F6F8]">
                        {primaryDet?.label ?? pri.whatObserved}
                      </div>
                      <div className="mt-0.5 font-mono-tech text-[11px] text-[#7E90A6]">
                        Source: {primaryDet?.sourceInfo ?? 'Mission Telemetry'} •{' '}
                        {latestTs ? `${latestTs.slice(0, 19)}Z` : 'Timestamp N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 font-mono-tech text-[10px]">
                    <span className="rounded bg-[#111B2A] px-2 py-1 text-[#B2C0D1]">
                      Life Safety: <strong className="text-[#F4F6F8]">{pri.scoreBreakdown.lifeSafety}/40</strong>
                    </span>
                    <span className="rounded bg-[#111B2A] px-2 py-1 text-[#B2C0D1]">
                      Infra: <strong className="text-[#F4F6F8]">{pri.scoreBreakdown.infrastructureCriticality}/25</strong>
                    </span>
                    <span className="rounded bg-[#111B2A] px-2 py-1 text-[#B2C0D1]">
                      Hazard: <strong className="text-[#F4F6F8]">{pri.scoreBreakdown.hazardEscalation}/20</strong>
                    </span>
                    <span className="rounded bg-[#111B2A] px-2 py-1 text-[#B2C0D1]">
                      Isolation: <strong className="text-[#F4F6F8]">{pri.scoreBreakdown.accessIsolation}/15</strong>
                    </span>
                    <span className="rounded bg-[#111B2A] px-2 py-1 text-[#EAB83E]">
                      Scenario:{' '}
                      {pri.scoreBreakdown.scenarioAdjustment >= 0
                        ? `+${pri.scoreBreakdown.scenarioAdjustment}`
                        : pri.scoreBreakdown.scenarioAdjustment}
                    </span>
                  </div>
                </div>

                {/* 7 Required Questions Grid */}
                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded bg-[#162336] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                      1. What was observed?
                    </div>
                    <p className="mt-1 text-xs text-[#F4F6F8]">{pri.whatObserved}</p>
                  </div>

                  <div className="rounded bg-[#162336] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                      2. Where was it observed?
                    </div>
                    <p className="mt-1 font-mono-tech text-[11px] text-[#F4F6F8]">
                      {pri.whereObserved}
                    </p>
                    <p className="mt-1 text-[11px] text-[#7E90A6]">
                      {pri.spatialContextSummary}
                    </p>
                  </div>

                  <div className="rounded bg-[#162336] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                      3. What evidence supports it?
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[#B2C0D1]">
                      {pri.supportingEvidence.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded bg-[#162336] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                      4. Confidence & Uncertainty
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#F4F6F8]">
                      {pri.confidenceAndUncertainty.confidenceLabel} (
                      {pri.confidenceAndUncertainty.evidenceConfidence}%)
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-[#B2C0D1]">
                      {pri.confidenceAndUncertainty.uncertaintyFactors.map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded bg-[#162336] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                      5. Why does it matter?
                    </div>
                    <p className="mt-1 text-xs text-[#B2C0D1]">{pri.whyItMatters}</p>
                  </div>

                  <div className="rounded bg-[#162336] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                      6. What should be verified?
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-[#F7D174]">
                      {pri.whatToVerify.map((v, i) => (
                        <li key={i}>{v}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 7. Suggested Action + Access & Verification Controls */}
                <div className="mt-3 flex flex-col justify-between gap-3 rounded border border-[#263C58] bg-[#111B2A]/80 p-3 lg:flex-row lg:items-center">
                  <div className="space-y-1 text-xs">
                    <div>
                      <span className="font-semibold text-[#49B88A]">
                        7. Suggested Next Action:{' '}
                      </span>
                      <span className="text-[#F4F6F8]">{pri.suggestedResponse}</span>
                    </div>
                    <div className="text-[11px] text-[#7E90A6]">
                      <strong>Accessibility Constraints:</strong>{' '}
                      {pri.accessibilityConsiderations}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateVerification(pri.id, 'verified')}
                      className="inline-flex items-center gap-1 rounded border border-[#49B88A]/50 bg-[#49B88A]/15 px-2.5 py-1 text-[11px] font-medium text-[#7DD6B1] hover:bg-[#49B88A]/25"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Mark Verified
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateVerification(pri.id, 'needs_verification')}
                      className="inline-flex items-center gap-1 rounded border border-[#EAB83E]/50 bg-[#EAB83E]/15 px-2.5 py-1 text-[11px] font-medium text-[#EAB83E] hover:bg-[#EAB83E]/25"
                    >
                      <HelpCircle className="h-3 w-3" /> Flag Verify
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Full Evidence Inspection Modal */}
      {inspectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspect Priority Evidence"
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#0B131F]/80 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#EAB83E]/50 bg-[#1B2B42] p-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#263C58] pb-3">
              <div>
                <span className="font-mono-tech text-xs text-[#EAB83E]">
                  EVIDENCE AUDIT • PRIORITY #{inspectedItem.rank}
                </span>
                <h2 className="text-base font-semibold text-[#F4F6F8]">
                  {inspectedItem.zoneName}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close evidence modal"
                onClick={() => setInspectedItem(null)}
                className="rounded p-1 text-[#B2C0D1] hover:bg-[#263C58] hover:text-[#F4F6F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <h3 className="mb-1.5 font-semibold text-[#F4F6F8]">
                  Deterministic Score Breakdown
                </h3>
                <div className="grid grid-cols-2 gap-2 rounded bg-[#162336] p-3 font-mono-tech sm:grid-cols-5">
                  <div>
                    <div className="text-[10px] text-[#7E90A6]">Life Safety</div>
                    <div className="text-[#F4F6F8]">
                      {inspectedItem.scoreBreakdown.lifeSafety}/40
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#7E90A6]">Infra Crit.</div>
                    <div className="text-[#F4F6F8]">
                      {inspectedItem.scoreBreakdown.infrastructureCriticality}/25
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#7E90A6]">Hazard Esc.</div>
                    <div className="text-[#F4F6F8]">
                      {inspectedItem.scoreBreakdown.hazardEscalation}/20
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#7E90A6]">Isolation</div>
                    <div className="text-[#F4F6F8]">
                      {inspectedItem.scoreBreakdown.accessIsolation}/15
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#7E90A6]">Scenario Adj.</div>
                    <div className="text-[#EAB83E]">
                      {inspectedItem.scoreBreakdown.scenarioAdjustment >= 0
                        ? `+${inspectedItem.scoreBreakdown.scenarioAdjustment}`
                        : inspectedItem.scoreBreakdown.scenarioAdjustment}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-1.5 font-semibold text-[#F4F6F8]">
                  Coordinate Provenance
                </h3>
                <ProvenanceBadge
                  provenance={inspectedItem.location?.provenance ?? 'unavailable'}
                  quality={inspectedItem.location?.quality}
                  errorMeters={inspectedItem.location?.estimatedErrorMeters}
                />
                {inspectedItem.location && (
                  <p className="mt-1.5 font-mono-tech text-[11px] text-[#B2C0D1]">
                    {inspectedItem.location.methodNote}
                  </p>
                )}
              </div>

              <div>
                <h3 className="mb-1.5 font-semibold text-[#F4F6F8]">
                  Linked Detection Records
                </h3>
                <div className="space-y-2">
                  {inspectedItem.detectionIds.map((detId) => {
                    const det = mission.detections.find((d) => d.id === detId);
                    if (!det) return null;
                    return (
                      <div
                        key={det.id}
                        className="flex items-center justify-between gap-2 rounded border border-[#263C58] bg-[#162336] p-2.5"
                      >
                        <div>
                          <div className="font-medium text-[#F4F6F8]">
                            {det.label}
                          </div>
                          <div className="font-mono-tech text-[10px] text-[#7E90A6]">
                            {det.sourceInfo} • Conf {Math.round(det.confidence * 100)}%
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedItem(null);
                            onInspectDetectionInExplorer(det.id);
                          }}
                          className="rounded bg-[#EAB83E] px-2.5 py-1 text-[11px] font-semibold text-[#111B2A]"
                        >
                          Open in Explorer
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
