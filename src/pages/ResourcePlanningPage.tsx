import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  MapPin,
  Radio,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import type { Mission, ResponseOption, SampleResource } from '@shared/types';
import { DisasterMap } from '../components/DisasterMap';
import { IllustrativeBadge, PriorityCategoryBadge } from '../components/StatusBadges';

interface ResourcePlanningPageProps {
  mission: Mission | null;
  onAssignResource: (resourceId: string, zoneId: string | null) => Promise<void>;
  onReviewResponse: (
    responseId: string,
    reviewStatus: 'pending_review' | 'approved' | 'dismissed',
    humanNotes?: string
  ) => Promise<void>;
  onBackToPriorities: () => void;
  onProceedToReport: () => void;
}

const RESOURCE_CATEGORY_LABELS: Record<
  NonNullable<ResponseOption['resourceCategory']>,
  string
> = {
  rescue_support: 'Rescue / Support Teams',
  medical_support: 'Medical Support',
  transport: 'Transport & Access',
  supplies: 'Supplies & Power',
  communication_support: 'Communication Support',
};

function unitIcon(type: SampleResource['unitType']) {
  switch (type) {
    case 'swift_water_boat':
      return <Anchor className="h-4 w-4 text-[#5CA4EA]" />;
    case 'comms_relay':
      return <Radio className="h-4 w-4 text-[#49B88A]" />;
    default:
      return <Truck className="h-4 w-4 text-[#EAB83E]" />;
  }
}

export const ResourcePlanningPage: React.FC<ResourcePlanningPageProps> = ({
  mission,
  onAssignResource,
  onReviewResponse,
  onBackToPriorities,
  onProceedToReport,
}) => {
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'top3' | 'needs_verify'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');

  const responseOptions = mission?.responseOptions ?? [];
  const priorities = mission?.priorities ?? [];

  const filteredResponses = useMemo(() => {
    return responseOptions.filter((opt) => {
      const pri = priorities.find((p) => p.id === opt.priorityId);
      if (priorityFilter === 'top3' && (!pri || pri.rank > 3)) return false;
      if (
        priorityFilter === 'needs_verify' &&
        (!pri || (!pri.highImpactUncertainFlag && pri.verificationStatus !== 'needs_verification'))
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && opt.resourceCategory !== categoryFilter) {
        return false;
      }
      const rStatus = opt.reviewStatus ?? 'pending_review';
      if (statusFilter !== 'all' && rStatus !== statusFilter) {
        return false;
      }
      if (zoneFilter !== 'all' && opt.zoneId !== zoneFilter) {
        return false;
      }
      return true;
    });
  }, [
    responseOptions,
    priorities,
    priorityFilter,
    categoryFilter,
    statusFilter,
    zoneFilter,
  ]);

  if (!mission) {
    return (
      <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-8 text-center text-sm text-[#B2C0D1]">
        Load or create a mission to access human-reviewed Resource Planning.
      </div>
    );
  }

  const approvedCount = responseOptions.filter((r) => r.reviewStatus === 'approved').length;
  const pendingReviewCount = responseOptions.filter(
    (r) => !r.reviewStatus || r.reviewStatus === 'pending_review'
  ).length;
  const assignedCount = mission.resources.filter((r) => r.assignedZoneId !== null).length;
  const outstandingVerifyCount = priorities.filter(
    (p) => p.highImpactUncertainFlag || p.verificationStatus === 'needs_verification'
  ).length;

  return (
    <div className="space-y-5">
      {/* Explicit Prototype Disclaimer & Workflow Navigation */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#EAB83E]/50 bg-[#1B2B42] p-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB83E]" />
          <div className="text-xs text-[#F4F6F8]">
            <div className="flex flex-wrap items-center gap-2">
              <strong>Human-Reviewed Resource Planning</strong>
              <IllustrativeBadge label="SIMULATED STAGING ONLY" />
            </div>
            <p className="mt-0.5 text-[#B2C0D1]">
              Recommendations below are grounded in Priority Queue evidence and require human approval. They are NOT confirmed real-world deployments or live dispatch inventory.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToPriorities}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#263C58] bg-[#162336] px-3 py-2 text-xs font-medium text-[#B2C0D1] hover:text-[#F4F6F8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Priority Queue
          </button>
          <button
            type="button"
            onClick={onProceedToReport}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#EAB83E] px-4 py-2 text-xs font-semibold text-[#111B2A] hover:bg-[#f2c657]"
          >
            Proceed to Mission Report
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Planning Overview Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-3.5">
          <div className="text-[11px] text-[#7E90A6]">Estimated Response Needs</div>
          <div className="mt-1 font-mono-tech text-lg font-semibold text-[#F4F6F8]">
            {responseOptions.length} Zone Plans
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            Derived from {priorities.length} prioritized zones
          </div>
        </div>
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-3.5">
          <div className="text-[11px] text-[#7E90A6]">Human Review Status</div>
          <div className="mt-1 font-mono-tech text-lg font-semibold text-[#49B88A]">
            {approvedCount} Approved / {pendingReviewCount} Pending
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            Final decisions remain under human control
          </div>
        </div>
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-3.5">
          <div className="text-[11px] text-[#7E90A6]">Sample Unit Staging</div>
          <div className="mt-1 font-mono-tech text-lg font-semibold text-[#EAB83E]">
            {assignedCount} / {mission.resources.length} Simulated
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            Illustrative staging pool only
          </div>
        </div>
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-3.5">
          <div className="text-[11px] text-[#7E90A6]">Outstanding Verifications</div>
          <div className="mt-1 font-mono-tech text-lg font-semibold text-[#E35858]">
            {outstandingVerifyCount} Request(s)
          </div>
          <div className="text-[11px] text-[#B2C0D1]">
            Incomplete data flagged before dispatch
          </div>
        </div>
      </div>

      {/* Filters for Priority, Resource Category, Review Status, and Location */}
      <div className="grid gap-2.5 rounded-lg border border-[#263C58] bg-[#1B2B42] p-3 sm:grid-cols-2 lg:grid-cols-4">
        <select
          aria-label="Filter recommendations by priority"
          value={priorityFilter}
          onChange={(e) =>
            setPriorityFilter(e.target.value as 'all' | 'top3' | 'needs_verify')
          }
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Priorities</option>
          <option value="top3">Top 3 Urgent Zones</option>
          <option value="needs_verify">Requires Verification First</option>
        </select>

        <select
          aria-label="Filter by resource category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Resource Categories</option>
          {Object.entries(RESOURCE_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by review status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Review Statuses</option>
          <option value="pending_review">Pending Human Review</option>
          <option value="approved">Human Approved</option>
          <option value="dismissed">Dismissed</option>
        </select>

        <select
          aria-label="Filter by zone location"
          value={zoneFilter}
          onChange={(e) => {
            setZoneFilter(e.target.value);
            setSelectedZoneId(e.target.value === 'all' ? null : e.target.value);
          }}
          className="rounded border border-[#263C58] bg-[#111B2A] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
        >
          <option value="all">All Locations / Zones</option>
          {priorities.map((p) => (
            <option key={p.zoneId} value={p.zoneId}>
              #{p.rank} {p.zoneName}
            </option>
          ))}
        </select>
      </div>

      {/* Main Split: Recommendations + Planning Map & Illustrative Staging Units */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Human-Reviewed Response Recommendations */}
        <div className="space-y-3 lg:col-span-7">
          <h2 className="text-sm font-semibold text-[#F4F6F8]">
            Suggested Response Recommendations ({filteredResponses.length})
          </h2>

          {filteredResponses.length === 0 ? (
            <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-6 text-center text-xs text-[#B2C0D1]">
              {responseOptions.length === 0
                ? 'Run Mission Analysis to generate priority-grounded response recommendations.'
                : 'No recommendations match the current filter criteria.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredResponses.map((opt) => {
                const pri = priorities.find((p) => p.id === opt.priorityId);
                const reviewStatus = opt.reviewStatus ?? 'pending_review';
                const catLabel = opt.resourceCategory
                  ? RESOURCE_CATEGORY_LABELS[opt.resourceCategory]
                  : 'Rescue / Support Teams';
                const isEditing = editingNoteId === opt.id;

                return (
                  <div
                    key={opt.id}
                    className={`rounded-lg border bg-[#1B2B42] p-4 transition ${
                      selectedZoneId === opt.zoneId
                        ? 'border-[#EAB83E]'
                        : reviewStatus === 'approved'
                        ? 'border-[#49B88A]/60'
                        : reviewStatus === 'dismissed'
                        ? 'border-[#263C58] opacity-65'
                        : 'border-[#263C58]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263C58] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {pri && (
                          <span className="font-mono-tech text-xs font-bold text-[#EAB83E]">
                            PRIORITY #{pri.rank}
                          </span>
                        )}
                        <h3 className="text-sm font-semibold text-[#F4F6F8]">
                          {opt.title}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-[#5CA4EA]/40 bg-[#5CA4EA]/15 px-2 py-0.5 text-[11px] font-medium text-[#90C4F4]">
                          {catLabel}
                        </span>
                        {pri && <PriorityCategoryBadge category={pri.category} />}
                      </div>
                    </div>

                    {/* Recommendation Reason & Estimated Need */}
                    <div className="mt-3 space-y-2 text-xs">
                      {opt.estimatedNeedLabel && (
                        <div className="rounded bg-[#162336] px-3 py-2">
                          <span className="font-semibold text-[#EAB83E]">
                            Estimated Need:{' '}
                          </span>
                          <span className="text-[#F4F6F8]">
                            {opt.estimatedNeedLabel}
                          </span>
                        </div>
                      )}
                      {opt.recommendationReason && (
                        <p className="text-[#B2C0D1]">
                          <strong className="text-[#F4F6F8]">Why recommended: </strong>
                          {opt.recommendationReason}
                        </p>
                      )}
                      <p className="text-[#B2C0D1]">
                        <strong className="text-[#F4F6F8]">Access & Staging: </strong>
                        {opt.routeNotes}
                      </p>
                    </div>

                    {/* Assumptions & Verification Prerequisites */}
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded bg-[#162336] p-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7E90A6]">
                          Assumptions
                        </div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-[#B2C0D1]">
                          {opt.assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded bg-[#162336] p-2.5">
                        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#EAB83E]">
                          <ShieldAlert className="h-3 w-3" />
                          Verification Required
                        </div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-[#B2C0D1]">
                          {opt.verificationPrerequisites.map((v, i) => (
                            <li key={i}>{v}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Human Planner Note Editor */}
                    {isEditing ? (
                      <div className="mt-3 space-y-2 rounded border border-[#EAB83E]/40 bg-[#111B2A] p-2.5">
                        <textarea
                          rows={2}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Add planner edits, staging instructions, or constraint caveats..."
                          className="w-full rounded border border-[#263C58] bg-[#162336] px-2.5 py-1.5 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="rounded border border-[#263C58] px-2.5 py-1 text-[11px] text-[#B2C0D1]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onReviewResponse(opt.id, reviewStatus, noteDraft);
                              setEditingNoteId(null);
                            }}
                            className="rounded bg-[#EAB83E] px-2.5 py-1 text-[11px] font-semibold text-[#111B2A]"
                          >
                            Save Note
                          </button>
                        </div>
                      </div>
                    ) : (
                      opt.humanNotes && (
                        <div className="mt-2.5 rounded border border-[#5CA4EA]/30 bg-[#5CA4EA]/10 px-3 py-1.5 text-[11px] text-[#D7E1EC]">
                          <strong>Planner Note:</strong> {opt.humanNotes}
                        </div>
                      )
                    )}

                    {/* Human Control Buttons */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#263C58] pt-3">
                      <div className="flex items-center gap-2 font-mono-tech text-[11px]">
                        <span className="text-[#7E90A6]">Review Status:</span>
                        <span
                          className={`uppercase font-semibold ${
                            reviewStatus === 'approved'
                              ? 'text-[#49B88A]'
                              : reviewStatus === 'dismissed'
                              ? 'text-[#7E90A6]'
                              : 'text-[#EAB83E]'
                          }`}
                        >
                          {reviewStatus.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedZoneId(opt.zoneId)}
                          className="inline-flex items-center gap-1 rounded border border-[#263C58] bg-[#162336] px-2.5 py-1 text-[11px] text-[#B2C0D1] hover:text-[#F4F6F8]"
                        >
                          <MapPin className="h-3 w-3" /> Highlight Zone
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(opt.id);
                            setNoteDraft(opt.humanNotes ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#263C58] bg-[#162336] px-2.5 py-1 text-[11px] text-[#B2C0D1] hover:text-[#F4F6F8]"
                        >
                          <Edit3 className="h-3 w-3" /> Edit Note
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onReviewResponse(opt.id, 'approved', opt.humanNotes)
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#49B88A]/50 bg-[#49B88A]/15 px-2.5 py-1 text-[11px] font-medium text-[#7DD6B1] hover:bg-[#49B88A]/25"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onReviewResponse(opt.id, 'dismissed', opt.humanNotes)
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#E35858]/40 bg-[#E35858]/10 px-2.5 py-1 text-[11px] text-[#F69292] hover:bg-[#E35858]/20"
                        >
                          <XCircle className="h-3 w-3" /> Dismiss
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Planning Map + Illustrative Sample Staging Pool */}
        <div className="space-y-4 lg:col-span-5">
          <DisasterMap
            detections={mission.detections}
            zones={mission.zones}
            priorities={mission.priorities}
            resources={mission.resources}
            selectedZoneId={selectedZoneId}
            onSelectZone={(zId) => {
              setSelectedZoneId(zId);
            }}
            heightClass="h-[290px]"
          />

          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[#F4F6F8]">
              Illustrative Sample Staging Units ({mission.resources.length})
            </h2>
            {mission.resources.map((res) => {
              const assignedPri = priorities.find(
                (p) => p.zoneId === res.assignedZoneId
              );
              return (
                <div
                  key={res.id}
                  className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 rounded bg-[#162336] p-2">
                        {unitIcon(res.unitType)}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-[#F4F6F8]">
                          {res.name}
                        </div>
                        <div className="font-mono-tech text-[10px] text-[#B2C0D1]">
                          {res.capacityLabel}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#7E90A6]">
                          Staging: {res.baseLocationName}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`rounded px-2 py-0.5 font-mono-tech text-[10px] uppercase ${
                        res.assignedZoneId
                          ? 'bg-[#49B88A]/20 text-[#7DD6B1]'
                          : 'bg-[#263C58] text-[#B2C0D1]'
                      }`}
                    >
                      {res.assignedZoneId ? 'Simulated Assign' : 'Sample Staged'}
                    </span>
                  </div>

                  <div className="mt-2 rounded bg-[#162336] px-2.5 py-1.5 text-[11px] text-[#B2C0D1]">
                    <strong>Constraint:</strong> {res.accessRequirements}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`assign-${res.id}`}
                      className="text-[11px] text-[#B2C0D1]"
                    >
                      Simulated Target Zone:
                    </label>
                    <select
                      id={`assign-${res.id}`}
                      value={res.assignedZoneId ?? ''}
                      onChange={(e) =>
                        onAssignResource(res.id, e.target.value || null)
                      }
                      className="rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 text-[11px] text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
                    >
                      <option value="">Unassigned (Staged)</option>
                      {priorities.map((p) => (
                        <option key={p.zoneId} value={p.zoneId}>
                          #{p.rank} {p.zoneName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {assignedPri && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#49B88A]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Simulated assignment to Priority #{assignedPri.rank}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
