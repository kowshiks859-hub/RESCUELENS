import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Cpu,
  FileVideo,
  Image as ImageIcon,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DisasterType, Mission } from '@shared/types';
import { IllustrativeBadge } from '../components/StatusBadges';

interface AnalysisPageProps {
  mission: Mission | null;
  isBusy: boolean;
  apiOffline: boolean;
  onRunAnalysis: (provenanceMode?: 'metadata_derived' | 'estimated' | 'unavailable') => Promise<void>;
  onResetSampleForDemo: () => Promise<void>;
  onCreateUploadedMission: (formData: FormData) => Promise<void>;
  onGoToEvidence: () => void;
}

const ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
];

interface SelectedFilePreview {
  file: File;
  previewUrl: string | null;
}

export const AnalysisPage: React.FC<AnalysisPageProps> = ({
  mission,
  isBusy,
  apiOffline,
  onRunAnalysis,
  onResetSampleForDemo,
  onCreateUploadedMission,
  onGoToEvidence,
}) => {
  const [name, setName] = useState('Sector 4 Post-Storm Reconnaissance');
  const [disasterType, setDisasterType] = useState<DisasterType>('flood');
  const [metadataNotes, setMetadataNotes] = useState('');
  const [provenanceMode, setProvenanceMode] = useState<
    'metadata_derived' | 'estimated' | 'unavailable'
  >('metadata_derived');
  const [gnssLat, setGnssLat] = useState('44.9782');
  const [gnssLon, setGnssLon] = useState('-93.2661');
  const [altitudeMeters, setAltitudeMeters] = useState('75');
  const [pitchDeg, setPitchDeg] = useState('-85');
  const [yawDeg, setYawDeg] = useState('15');
  const [fovDeg, setFovDeg] = useState('78');
  const [hdop, setHdop] = useState('1.3');
  const [selectedItems, setSelectedItems] = useState<SelectedFilePreview[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(-1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      selectedItems.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Animate visual stage progression while pipeline is running
  useEffect(() => {
    if (!isBusy) {
      setActiveStageIdx(-1);
      return;
    }
    setActiveStageIdx(0);
    const total = mission?.pipelineSteps.length ?? 7;
    const timer = window.setInterval(() => {
      setActiveStageIdx((prev) => (prev + 1 < total ? prev + 1 : prev));
    }, 180);
    return () => window.clearInterval(timer);
  }, [isBusy, mission?.pipelineSteps.length]);

  const validateAndSetFiles = (incoming: File[], append = false) => {
    setFormError(null);
    if (incoming.length === 0) return;

    const invalid = incoming.find((f) => !ACCEPTED_TYPES.includes(f.type));
    if (invalid) {
      setFormError(
        `Unsupported file "${invalid.name}". Only JPG, PNG, WebP images or MP4/WebM videos are permitted.`
      );
      return;
    }

    const tooBig = incoming.find((f) => f.size > 25 * 1024 * 1024);
    if (tooBig) {
      setFormError(`File "${tooBig.name}" exceeds the 25 MB upload limit.`);
      return;
    }

    setSelectedItems((prev) => {
      if (!append) {
        prev.forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
      }
      const nextNew: SelectedFilePreview[] = incoming.map((file) => ({
        file,
        previewUrl: file.type.startsWith('image/')
          ? URL.createObjectURL(file)
          : null,
      }));
      const combined = append ? [...prev, ...nextNew] : nextNew;
      if (combined.length > 6) {
        combined.slice(6).forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
      }
      return combined.slice(0, 6);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    validateAndSetFiles(files, false);
    if (e.target) e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    validateAndSetFiles(files, selectedItems.length > 0);
  };

  const handleRemoveFile = (index: number) => {
    setSelectedItems((prev) => {
      const target = prev[index];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleClearAllFiles = () => {
    setSelectedItems((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      return [];
    });
    setFormError(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (apiOffline) {
      setFormError(
        'Backend API is unreachable. Custom image upload requires the backend server; use Demo Mode above to evaluate the illustrative flood mission.'
      );
      return;
    }

    if (selectedItems.length === 0) {
      setFormError('Select or drop at least one image or video file to start analysis.');
      return;
    }

    const fd = new FormData();
    fd.append('name', name.trim());
    fd.append('disasterType', disasterType);
    fd.append('metadataNotes', metadataNotes);
    fd.append('coordinateProvenanceMode', provenanceMode);

    if (provenanceMode !== 'unavailable') {
      fd.append('gnssLat', gnssLat);
      fd.append('gnssLon', gnssLon);
      fd.append('altitudeMeters', altitudeMeters);
      fd.append('pitchDeg', pitchDeg);
      fd.append('yawDeg', yawDeg);
      fd.append('fovDeg', fovDeg);
      fd.append('hdop', hdop);
    }

    for (const item of selectedItems) {
      fd.append('files', item.file);
    }

    try {
      await onCreateUploadedMission(fd);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const avgConfidencePct =
    mission && mission.detections.length > 0
      ? Math.round(
          (mission.detections.reduce((sum, d) => sum + d.confidence, 0) /
            mission.detections.length) *
            100
        )
      : null;

  const uncertainDetectionsCount =
    mission?.detections.filter((d) => d.damageAssessment.severity === 'uncertain')
      .length ?? 0;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Mission Input & Upload Form */}
      <div className="space-y-5 lg:col-span-6">
        {/* Sample Demo Launcher / Offline Demo Mode */}
        <div className="rounded-lg border border-[#EAB83E]/40 bg-[#1B2B42] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#F4F6F8]">
                  {apiOffline
                    ? 'DEMO MODE: Riverbend Flash Flood (Offline Fallback)'
                    : 'Prepared Demo Mission: Riverbend Flash Flood'}
                </h2>
                <IllustrativeBadge label={apiOffline ? 'DEMO MODE' : 'ILLUSTRATIVE SAMPLE'} />
              </div>
              <p className="mt-1 text-xs text-[#B2C0D1]">
                {apiOffline
                  ? 'Backend API unavailable — running client-side illustrative flood sample without fabricating live detections.'
                  : 'Stage the 5-frame illustrative flood mission from step 0 and execute the full multi-agent pipeline.'}
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={onResetSampleForDemo}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#EAB83E]/60 bg-[#EAB83E]/15 px-3 py-2 text-xs font-semibold text-[#EAB83E] hover:bg-[#EAB83E]/25 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {apiOffline ? 'Load Demo Mode' : 'Stage Sample Mission'}
            </button>
          </div>
        </div>

        {/* Custom Upload Form */}
        <form
          onSubmit={handleUploadSubmit}
          className="space-y-4 rounded-lg border border-[#263C58] bg-[#1B2B42] p-5"
        >
          <div>
            <h2 className="text-sm font-semibold text-[#F4F6F8]">
              Upload Drone / Satellite Disaster Imagery
            </h2>
            <p className="mt-0.5 text-xs text-[#7E90A6]">
              Drag-and-drop or browse (JPG, PNG, WebP, MP4, WebM • max 25 MB each). Coordinates are only computed if valid GNSS metadata is supplied.
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded border border-[#E35858]/50 bg-[#E35858]/15 p-3 text-xs text-[#F69292]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mission-name"
                className="block text-xs font-medium text-[#B2C0D1]"
              >
                Mission Name
              </label>
              <input
                id="mission-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded border border-[#263C58] bg-[#111B2A] px-3 py-2 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="disaster-type"
                className="block text-xs font-medium text-[#B2C0D1]"
              >
                Disaster Type
              </label>
              <select
                id="disaster-type"
                value={disasterType}
                onChange={(e) => setDisasterType(e.target.value as DisasterType)}
                className="mt-1 w-full rounded border border-[#263C58] bg-[#111B2A] px-3 py-2 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
              >
                <option value="flood">Flash Flood / Inundation</option>
                <option value="earthquake">Earthquake / Structural</option>
                <option value="landslide">Landslide / Mudflow</option>
                <option value="wildfire">Wildfire Perimeter</option>
                <option value="cyclone">Cyclone / Wind Damage</option>
                <option value="infrastructure">Critical Infrastructure Failure</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="media-upload"
                className="block text-xs font-medium text-[#B2C0D1]"
              >
                Imagery / Video Files
              </label>
              {selectedItems.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[#EAB83E] hover:underline"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAllFiles}
                    className="text-[#7E90A6] hover:text-[#F69292]"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            <label
              htmlFor="media-upload"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-5 text-center transition ${
                isDragging
                  ? 'border-[#EAB83E] bg-[#EAB83E]/10'
                  : 'border-[#334E70] bg-[#111B2A]/80 hover:border-[#EAB83E]'
              }`}
            >
              <Upload className="h-5 w-5 text-[#EAB83E]" />
              <span className="mt-1.5 text-xs font-medium text-[#F4F6F8]">
                Drag & drop drone/satellite images here, or click to browse
              </span>
              <span className="mt-0.5 font-mono-tech text-[11px] text-[#7E90A6]">
                .jpg .png .webp .mp4 .webm (up to 6 files)
              </span>
              <input
                ref={fileInputRef}
                id="media-upload"
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.mp4,.webm"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {selectedItems.length > 0 && (
              <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {selectedItems.map((item, idx) => (
                  <li
                    key={`${item.file.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded border border-[#263C58] bg-[#162336] p-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-11 w-14 shrink-0 rounded border border-[#263C58] object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded border border-[#263C58] bg-[#111B2A]">
                          {item.file.type.startsWith('video/') ? (
                            <FileVideo className="h-5 w-5 text-[#5CA4EA]" />
                          ) : (
                            <ImageIcon className="h-5 w-5 text-[#49B88A]" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-mono-tech text-[11px] font-medium text-[#F4F6F8]">
                          {item.file.name}
                        </div>
                        <div className="font-mono-tech text-[10px] text-[#7E90A6]">
                          {(item.file.size / 1024).toFixed(0)} KB
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => handleRemoveFile(idx)}
                      className="rounded p-1 text-[#7E90A6] hover:bg-[#263C58] hover:text-[#F69292]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Georeferencing & Camera Orientation Inputs */}
          <div className="space-y-3 rounded border border-[#263C58] bg-[#162336] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F4F6F8]">
                GNSS & Camera Orientation Metadata
              </span>
              <select
                aria-label="Coordinate provenance mode"
                value={provenanceMode}
                onChange={(e) =>
                  setProvenanceMode(
                    e.target.value as 'metadata_derived' | 'estimated' | 'unavailable'
                  )
                }
                className="rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 text-[11px] text-[#EAB83E]"
              >
                <option value="metadata_derived">Metadata-Derived (GNSS + Orientation)</option>
                <option value="estimated">Estimated (Coarse / Unvalidated)</option>
                <option value="unavailable">No GNSS Metadata (Omit Coordinates)</option>
              </select>
            </div>

            {provenanceMode !== 'unavailable' ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="block font-mono-tech text-[10px] text-[#7E90A6]">
                    GNSS Lat (°)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={gnssLat}
                    onChange={(e) => setGnssLat(e.target.value)}
                    className="mt-0.5 w-full rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] text-[#7E90A6]">
                    GNSS Lon (°)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={gnssLon}
                    onChange={(e) => setGnssLon(e.target.value)}
                    className="mt-0.5 w-full rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] text-[#7E90A6]">
                    Altitude AGL (m)
                  </label>
                  <input
                    type="number"
                    value={altitudeMeters}
                    onChange={(e) => setAltitudeMeters(e.target.value)}
                    className="mt-0.5 w-full rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] text-[#7E90A6]">
                    Pitch (-90 nadir)
                  </label>
                  <input
                    type="number"
                    min="-90"
                    max="0"
                    value={pitchDeg}
                    onChange={(e) => setPitchDeg(e.target.value)}
                    className="mt-0.5 w-full rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] text-[#7E90A6]">
                    Yaw / Heading (°)
                  </label>
                  <input
                    type="number"
                    value={yawDeg}
                    onChange={(e) => setYawDeg(e.target.value)}
                    className="mt-0.5 w-full rounded border border-[#263C58] bg-[#111B2A] px-2 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] text-[#7E90A6]">
                    HDOP / FOV (°)
                  </label>
                  <div className="mt-0.5 flex gap-1">
                    <input
                      type="number"
                      step="0.1"
                      aria-label="HDOP"
                      value={hdop}
                      onChange={(e) => setHdop(e.target.value)}
                      className="w-1/2 rounded border border-[#263C58] bg-[#111B2A] px-1.5 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                    />
                    <input
                      type="number"
                      aria-label="FOV degrees"
                      value={fovDeg}
                      onChange={(e) => setFovDeg(e.target.value)}
                      className="w-1/2 rounded border border-[#263C58] bg-[#111B2A] px-1.5 py-1 font-mono-tech text-xs text-[#F4F6F8]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#B2C0D1]">
                Georeferencing disabled: RescueLens will mark detections as{' '}
                <span className="font-mono-tech text-[#E35858]">Location Unavailable</span>{' '}
                rather than inventing coordinates.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="mission-notes"
              className="block text-xs font-medium text-[#B2C0D1]"
            >
              Mission Metadata Notes (Optional)
            </label>
            <textarea
              id="mission-notes"
              rows={2}
              value={metadataNotes}
              onChange={(e) => setMetadataNotes(e.target.value)}
              placeholder="Platform callsign, sensor model, weather / visibility notes..."
              className="mt-1 w-full rounded border border-[#263C58] bg-[#111B2A] px-3 py-2 text-xs text-[#F4F6F8] focus:border-[#EAB83E] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#EAB83E]/60 bg-[#263C58] px-4 py-2.5 text-sm font-semibold text-[#F4F6F8] hover:bg-[#334E70] disabled:opacity-50"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#EAB83E]" />
            ) : (
              <Upload className="h-4 w-4 text-[#EAB83E]" />
            )}
            {isBusy ? 'Processing Uploaded Media...' : 'Upload & Start Analysis'}
          </button>
        </form>
      </div>

      {/* Right: Multi-Agent Pipeline Monitor & Returned Summary */}
      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-lg border border-[#263C58] bg-[#1B2B42] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263C58] pb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F6F8]">
                Agentic Assessment Pipeline
              </h2>
              <p className="mt-0.5 text-xs text-[#B2C0D1]">
                Active Mission:{' '}
                <span className="font-medium text-[#F4F6F8]">
                  {mission ? mission.name : 'None staged'}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!mission || isBusy}
                onClick={() => onRunAnalysis()}
                className="inline-flex items-center gap-2 rounded-md bg-[#EAB83E] px-4 py-2 text-xs font-semibold text-[#111B2A] hover:bg-[#f2c657] disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {isBusy ? 'Analyzing...' : 'Start Analysis'}
              </button>
            </div>
          </div>

          {!mission ? (
            <div className="mt-4 rounded border border-[#263C58] bg-[#111B2A]/60 p-6 text-center text-xs text-[#B2C0D1]">
              No mission active. Upload imagery on the left or load the illustrative flood demo.
            </div>
          ) : (
            <ol className="mt-4 space-y-2.5">
              {mission.pipelineSteps.map((step, idx) => {
                const isRunningVisual = isBusy && activeStageIdx === idx;
                const isDoneVisual = isBusy
                  ? idx < activeStageIdx
                  : step.status === 'completed';
                const isErr = !isBusy && step.status === 'error';

                const displayLabel =
                  step.stepKey === 'object_detection'
                    ? 'Image Interpretation (Object Detection)'
                    : step.stepKey === 'georeferencing'
                    ? 'Geospatial Analysis (Georeferencing)'
                    : step.stepKey === 'priority_reasoning'
                    ? 'Priority Assessment'
                    : step.label;

                return (
                  <li
                    key={step.stepKey}
                    className={`rounded-md border p-3 transition ${
                      isRunningVisual
                        ? 'border-[#EAB83E] bg-[#EAB83E]/10'
                        : isDoneVisual
                        ? 'border-[#49B88A]/40 bg-[#162336]'
                        : isErr
                        ? 'border-[#E35858]/60 bg-[#E35858]/10'
                        : 'border-[#263C58] bg-[#111B2A]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#263C58] bg-[#111B2A] font-mono-tech text-xs text-[#B2C0D1]">
                          {idx + 1}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#F4F6F8]">
                            {displayLabel}
                          </span>
                          <span className="rounded bg-[#111B2A] px-1.5 py-0.5 font-mono-tech text-[10px] text-[#7E90A6]">
                            {step.agentName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 font-mono-tech text-[11px]">
                        {!isBusy && step.durationMs > 0 && (
                          <span className="text-[#7E90A6]">{step.durationMs}ms</span>
                        )}
                        {isDoneVisual && (
                          <span className="inline-flex items-center gap-1 text-[#49B88A]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> DONE
                          </span>
                        )}
                        {isRunningVisual && (
                          <span className="inline-flex items-center gap-1 text-[#EAB83E]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> RUNNING
                          </span>
                        )}
                        {isErr && (
                          <span className="inline-flex items-center gap-1 text-[#E35858]">
                            <AlertCircle className="h-3.5 w-3.5" /> ERROR
                          </span>
                        )}
                        {!isDoneVisual && !isRunningVisual && !isErr && (
                          <span className="text-[#7E90A6]">PENDING</span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 pl-8 text-xs text-[#B2C0D1]">{step.summary}</p>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-4 flex items-start gap-2 rounded border border-[#263C58] bg-[#111B2A] p-3 text-xs text-[#B2C0D1]">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB83E]" />
            <span>
              Pipeline enforces structured JSON contracts across Image Interpretation, Damage Assessment, Geospatial Analysis, Spatial Reasoning, Priority Assessment, and Response Planning.
            </span>
          </div>
        </div>

        {/* Concise Returned Analysis Summary */}
        {mission && mission.status === 'completed' && !isBusy && (
          <div className="rounded-lg border border-[#49B88A]/50 bg-[#1B2B42] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263C58] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F4F6F8]">
                  Returned Assessment Summary
                </h3>
                <p className="text-xs text-[#7E90A6]">
                  {mission.isIllustrativeSample
                    ? 'Illustrative flood dataset results — clearly labeled for demo evaluation'
                    : 'Deterministic backend pipeline output from uploaded media'}
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToEvidence}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#EAB83E] px-3.5 py-2 text-xs font-semibold text-[#111B2A] hover:bg-[#f2c657]"
              >
                <Compass className="h-3.5 w-3.5" />
                Open in Evidence Explorer
              </button>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded bg-[#162336] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#7E90A6]">
                  Objects & Zones
                </div>
                <div className="mt-1 font-mono-tech text-sm font-semibold text-[#F4F6F8]">
                  {mission.detections.length} Detections
                </div>
                <div className="text-[11px] text-[#B2C0D1]">
                  {mission.priorities.length} priority zones ranked
                </div>
              </div>

              <div className="rounded bg-[#162336] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#7E90A6]">
                  Confidence & Uncertainty
                </div>
                <div className="mt-1 font-mono-tech text-sm font-semibold text-[#EAB83E]">
                  {avgConfidencePct !== null ? `${avgConfidencePct}% Avg Conf.` : 'N/A'}
                </div>
                <div className="text-[11px] text-[#B2C0D1]">
                  {uncertainDetectionsCount} uncertain damage signal(s)
                </div>
              </div>

              <div className="rounded bg-[#162336] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#7E90A6]">
                  Georeferencing
                </div>
                <div className="mt-1 font-mono-tech text-sm font-semibold text-[#F4F6F8]">
                  {mission.georeferenceSummary.estimatedMeanErrorMeters !== null
                    ? `±${mission.georeferenceSummary.estimatedMeanErrorMeters}m`
                    : 'Unavailable'}
                </div>
                <div className="text-[11px] text-[#B2C0D1]">
                  {mission.georeferenceSummary.unavailableCount} un-georeferenced
                </div>
              </div>
            </div>

            {mission.detections.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#7E90A6]">
                  Detected Objects & Damage Indicators
                </div>
                <ul className="space-y-1">
                  {mission.detections.slice(0, 4).map((det) => (
                    <li
                      key={det.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#162336] px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-[#F4F6F8]">{det.label}</span>
                      <span className="flex items-center gap-2 font-mono-tech text-[11px]">
                        <span className="text-[#EAB83E]">
                          {Math.round(det.confidence * 100)}%
                        </span>
                        <span className="rounded bg-[#111B2A] px-1.5 py-0.5 uppercase text-[#B2C0D1]">
                          {det.damageAssessment.severity}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                {uncertainDetectionsCount > 0 && (
                  <p className="flex items-center gap-1.5 pt-1 text-[11px] text-[#EAB83E]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Uncertain detections are flagged for verification in Priority Queue rather than dropped.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
