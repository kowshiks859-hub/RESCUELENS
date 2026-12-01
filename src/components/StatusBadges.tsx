import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  HelpCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  CoordinateProvenance,
  CoordinateQuality,
  PriorityCategory,
  VerificationStatus,
} from '@shared/types';

export const IllustrativeBadge: React.FC<{ label?: string }> = ({
  label = 'ILLUSTRATIVE SAMPLE',
}) => (
  <span className="inline-flex items-center gap-1 rounded border border-[#EAB83E]/40 bg-[#EAB83E]/15 px-2 py-0.5 font-mono-tech text-[11px] font-medium uppercase tracking-wider text-[#EAB83E]">
    <AlertTriangle className="h-3 w-3" />
    {label}
  </span>
);

export const PriorityCategoryBadge: React.FC<{ category: PriorityCategory }> = ({
  category,
}) => {
  const styles: Record<PriorityCategory, { text: string; cls: string }> = {
    immediate_life_safety: {
      text: 'Immediate Life Safety',
      cls: 'border-[#E35858]/50 bg-[#E35858]/15 text-[#F69292]',
    },
    urgent_verification: {
      text: 'Urgent Verification',
      cls: 'border-[#EAB83E]/60 bg-[#EAB83E]/20 text-[#F7D174]',
    },
    critical_infrastructure: {
      text: 'Critical Infrastructure',
      cls: 'border-[#5CA4EA]/50 bg-[#5CA4EA]/15 text-[#90C4F4]',
    },
    access_corridor: {
      text: 'Access Corridor',
      cls: 'border-[#B2C0D1]/40 bg-[#263C58] text-[#D7E1EC]',
    },
    monitor: {
      text: 'Monitor',
      cls: 'border-[#49B88A]/40 bg-[#49B88A]/15 text-[#7DD6B1]',
    },
  };

  const s = styles[category];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${s.cls}`}
    >
      <ShieldAlert className="h-3 w-3" />
      {s.text}
    </span>
  );
};

export const VerificationBadge: React.FC<{ status: VerificationStatus }> = ({
  status,
}) => {
  const config: Record<
    VerificationStatus,
    { label: string; cls: string; icon: React.ReactNode }
  > = {
    verified: {
      label: 'Field Verified',
      cls: 'border-[#49B88A]/50 bg-[#49B88A]/15 text-[#7DD6B1]',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    needs_verification: {
      label: 'Needs Verification',
      cls: 'border-[#EAB83E]/50 bg-[#EAB83E]/15 text-[#EAB83E]',
      icon: <HelpCircle className="h-3 w-3" />,
    },
    unverified: {
      label: 'Unverified',
      cls: 'border-[#7E90A6]/40 bg-[#263C58]/80 text-[#B2C0D1]',
      icon: <Clock className="h-3 w-3" />,
    },
    dismissed: {
      label: 'Dismissed',
      cls: 'border-[#7E90A6]/30 bg-[#111B2A] text-[#7E90A6]',
      icon: <XCircle className="h-3 w-3" />,
    },
  };

  const c = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${c.cls}`}
    >
      {c.icon}
      {c.label}
    </span>
  );
};

export const ProvenanceBadge: React.FC<{
  provenance: CoordinateProvenance;
  quality?: CoordinateQuality;
  errorMeters?: number | null;
}> = ({ provenance, quality, errorMeters }) => {
  const labels: Record<CoordinateProvenance, { text: string; cls: string }> = {
    metadata_derived: {
      text: 'Metadata-Derived',
      cls: 'border-[#5CA4EA]/40 bg-[#5CA4EA]/15 text-[#90C4F4]',
    },
    estimated: {
      text: 'Estimated (Unvalidated)',
      cls: 'border-[#EAB83E]/40 bg-[#EAB83E]/15 text-[#EAB83E]',
    },
    illustrative_sample: {
      text: 'Illustrative Sample Loc',
      cls: 'border-[#EAB83E]/40 bg-[#EAB83E]/15 text-[#EAB83E]',
    },
    unavailable: {
      text: 'Location Unavailable',
      cls: 'border-[#E35858]/40 bg-[#E35858]/15 text-[#F69292]',
    },
  };

  const info = labels[provenance];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono-tech text-[11px] ${info.cls}`}
    >
      <Compass className="h-3 w-3" />
      <span>{info.text}</span>
      {typeof errorMeters === 'number' && provenance !== 'unavailable' && (
        <span className="opacity-85">±{errorMeters}m</span>
      )}
      {quality === 'low_unvalidated' && (
        <span className="rounded bg-[#E35858]/30 px-1 text-[10px] text-[#F69292]">
          LOW
        </span>
      )}
    </span>
  );
};

export const AgentModeChip: React.FC<{
  mode: 'deterministic_prototype' | 'hybrid_llm_assisted';
}> = ({ mode }) => (
  <span className="inline-flex items-center gap-1.5 rounded border border-[#263C58] bg-[#162336] px-2.5 py-1 font-mono-tech text-[11px] text-[#B2C0D1]">
    <Eye className="h-3.5 w-3.5 text-[#49B88A]" />
    {mode === 'hybrid_llm_assisted'
      ? 'Deterministic Scoring + Server LLM Key'
      : 'Deterministic Prototype Engine'}
  </span>
);
