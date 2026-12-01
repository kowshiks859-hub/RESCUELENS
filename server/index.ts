import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type {
  MediaAsset,
  Mission,
  ScenarioFactorId,
  VerificationStatus,
} from '../shared/types.js';
import {
  createIllustrativeSampleMission,
  createInitialPipelineSteps,
  getIllustrativeFloodSampleData,
} from './data/sampleFloodMission.js';
import {
  applyPriorityShiftScenario,
  executeAssessmentPipeline,
} from './services/pipelineRunner.js';
import { SCENARIO_DEFINITIONS } from './agents/priorityAgent.js';
import { summarizeGeoreferencing } from './agents/geospatialAgent.js';
import { missionToCsv, missionToGeoJson } from './services/exportService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'rescuelens-uploads')
  : path.join(ROOT_DIR, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.webm']);
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);
    cb(null, `${Date.now()}-${safeBase}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 6,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk =
      ALLOWED_IMAGE_MIME.has(file.mimetype) || ALLOWED_VIDEO_MIME.has(file.mimetype);
    const extOk = ALLOWED_EXTENSIONS.has(ext);
    if (!mimeOk || !extOk) {
      cb(
        new Error(
          `Unsupported file type (${file.originalname}). Allowed: JPG, PNG, WebP, MP4, WebM.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

// In-memory mission store initialized with the illustrative flood sample mission
const missions = new Map<string, Mission>();
const initialSample = createIllustrativeSampleMission(true);
missions.set(initialSample.id, initialSample);

const CreateMissionSchema = z.object({
  name: z.string().trim().min(2).max(120),
  disasterType: z.enum([
    'flood',
    'earthquake',
    'wildfire',
    'landslide',
    'cyclone',
    'infrastructure',
  ]),
  metadataNotes: z.string().max(1000).optional(),
  coordinateProvenanceMode: z
    .enum(['metadata_derived', 'estimated', 'unavailable'])
    .default('unavailable'),
  gnssLat: z.coerce.number().min(-90).max(90).optional(),
  gnssLon: z.coerce.number().min(-180).max(180).optional(),
  altitudeMeters: z.coerce.number().min(5).max(15000).optional(),
  pitchDeg: z.coerce.number().min(-90).max(0).optional(),
  yawDeg: z.coerce.number().min(-360).max(360).optional(),
  fovDeg: z.coerce.number().min(15).max(140).optional(),
  hdop: z.coerce.number().min(0.4).max(20).optional(),
});

const ScenarioSchema = z.object({
  scenarioId: z.enum([
    'baseline',
    'rising_floodwaters',
    'bridge_compromised',
    'medical_surge',
    'nightfall_visibility',
  ]),
});

const VerifySchema = z.object({
  verificationStatus: z.enum([
    'unverified',
    'needs_verification',
    'verified',
    'dismissed',
  ]),
});

const AssignResourceSchema = z.object({
  zoneId: z.string().nullable(),
});

const ReviewResponseSchema = z.object({
  reviewStatus: z.enum(['pending_review', 'approved', 'dismissed']),
  humanNotes: z.string().max(600).optional(),
});

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.use('/uploads', express.static(UPLOADS_DIR, { dotfiles: 'deny' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'RescueLens API',
      agentMode: process.env.GEMINI_API_KEY?.trim()
        ? 'hybrid_llm_assisted'
        : 'deterministic_prototype',
      scenarios: SCENARIO_DEFINITIONS,
    });
  });

  app.get('/api/scenarios', (_req, res) => {
    res.json({ scenarios: SCENARIO_DEFINITIONS });
  });

  app.get('/api/missions', (_req, res) => {
    res.json({
      missions: Array.from(missions.values()),
    });
  });

  app.get('/api/missions/:id', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    res.json({ mission });
  });

  /**
   * Stage or reset the prepared Illustrative Flood Demo Mission.
   * ?completed=false stages it ready to run step-by-step in Mission Analysis.
   */
  app.post('/api/missions/sample/reset', (req, res) => {
    const completed = req.query.completed === 'true';
    const sample = createIllustrativeSampleMission(completed);
    missions.set(sample.id, sample);
    res.json({ mission: sample });
  });

  /**
   * Create a new mission from uploaded images/videos + optional GNSS/camera metadata.
   */
  app.post('/api/missions', upload.array('files', 6), (req, res) => {
    const parsed = CreateMissionSchema.safeParse({
      ...req.body,
      gnssLat: req.body.gnssLat === '' ? undefined : req.body.gnssLat,
      gnssLon: req.body.gnssLon === '' ? undefined : req.body.gnssLon,
      altitudeMeters: req.body.altitudeMeters === '' ? undefined : req.body.altitudeMeters,
      pitchDeg: req.body.pitchDeg === '' ? undefined : req.body.pitchDeg,
      yawDeg: req.body.yawDeg === '' ? undefined : req.body.yawDeg,
      fovDeg: req.body.fovDeg === '' ? undefined : req.body.fovDeg,
      hdop: req.body.hdop === '' ? undefined : req.body.hdop,
    });

    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid mission metadata.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({
        error: 'At least one supported image (JPG/PNG/WebP) or video (MP4/WebM) file is required.',
      });
      return;
    }

    const data = parsed.data;
    const hasCoords =
      data.coordinateProvenanceMode !== 'unavailable' &&
      typeof data.gnssLat === 'number' &&
      typeof data.gnssLon === 'number';

    const effectiveProvenanceMode = hasCoords ? data.coordinateProvenanceMode : 'unavailable';
    const now = new Date().toISOString();
    const id = `mission-${Date.now()}`;

    const mediaAssets: MediaAsset[] = files.map((file, i) => {
      const isVideo = ALLOWED_VIDEO_MIME.has(file.mimetype);
      return {
        id: `upl-media-${i + 1}`,
        filename: file.originalname,
        mediaType: isVideo ? 'video' : 'image',
        url: `/uploads/${file.filename}`,
        width: 1200,
        height: 750,
        capturedAt: now,
        sourceLabel: isVideo ? 'Uploaded Video Stream' : 'Uploaded Field Imagery',
        isIllustrativeSample: false,
        gnssMetadata: {
          lat: hasCoords ? data.gnssLat : undefined,
          lon: hasCoords ? data.gnssLon : undefined,
          altitudeMeters: data.altitudeMeters,
          pitchDeg: data.pitchDeg,
          yawDeg: data.yawDeg,
          fovDeg: data.fovDeg,
          hdop: data.hdop,
          provenanceLabel: hasCoords
            ? `User-entered ${effectiveProvenanceMode.replace('_', ' ')}`
            : 'GNSS Unavailable',
        },
      };
    });

    const sampleResources = getIllustrativeFloodSampleData().resources;

    const zones = hasCoords
      ? [
          {
            id: `zone-upl-${id}`,
            name: `${data.name} — Primary Assessment Sector`,
            zoneType: 'affected_area' as const,
            status: 'Uploaded Imagery Sector (Awaiting Verification)',
            accessConstraint: 'Ground access status unverified from imagery alone.',
            geometryType: 'point' as const,
            coordinates: [[data.gnssLat!, data.gnssLon!]] as [number, number][],
            isIllustrativeSample: false,
          },
        ]
      : [];

    const mission: Mission = {
      id,
      name: data.name,
      disasterType: data.disasterType,
      status: 'ready',
      isIllustrativeSample: false,
      disclaimer:
        'PROTOTYPE ASSESSMENT — Uploaded media evaluated with deterministic inspection rules. All staged response units remain illustrative samples.',
      regionLabel: hasCoords
        ? `${data.gnssLat!.toFixed(4)}, ${data.gnssLon!.toFixed(4)} (Unvalidated)`
        : 'Coordinates Unavailable',
      createdAt: now,
      updatedAt: now,
      agentMode: process.env.GEMINI_API_KEY?.trim()
        ? 'hybrid_llm_assisted'
        : 'deterministic_prototype',
      dataSourceStatus: {
        imageryCount: mediaAssets.filter((m) => m.mediaType === 'image').length,
        videoCount: mediaAssets.filter((m) => m.mediaType === 'video').length,
        gnssTelemetryStatus: hasCoords ? 'metadata_present' : 'unavailable',
        gisContextStatus: hasCoords ? 'corridor_overlay' : 'unavailable',
      },
      activeScenario: 'baseline',
      pipelineSteps: createInitialPipelineSteps(),
      media: mediaAssets,
      detections: [],
      zones,
      priorities: [],
      resources: sampleResources,
      responseOptions: [],
      timeline: [
        {
          id: `evt-create-${Date.now()}`,
          timestamp: now,
          actor: 'Ingestion Validator',
          title: 'Mission Created from Uploaded Media',
          detail: `${mediaAssets.length} file(s) validated. Georeferencing mode: ${effectiveProvenanceMode}.`,
          severity: 'info',
        },
      ],
      georeferenceSummary: summarizeGeoreferencing([]),
      metadataNotes: data.metadataNotes,
    };

    missions.set(mission.id, mission);
    res.status(201).json({ mission, provenanceMode: effectiveProvenanceMode });
  });

  app.post('/api/missions/:id/analyze', async (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const mode =
      req.body?.provenanceMode === 'estimated' || req.body?.provenanceMode === 'unavailable'
        ? req.body.provenanceMode
        : mission.dataSourceStatus.gnssTelemetryStatus === 'unavailable'
        ? 'unavailable'
        : 'metadata_derived';

    const result = await executeAssessmentPipeline(mission, mode);
    missions.set(result.id, result);
    res.json({ mission: result });
  });

  app.post('/api/missions/:id/scenario', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const parsed = ScenarioSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scenario factor ID.' });
      return;
    }
    const updated = applyPriorityShiftScenario(
      mission,
      parsed.data.scenarioId as ScenarioFactorId
    );
    missions.set(updated.id, updated);
    res.json({ mission: updated });
  });

  app.patch('/api/missions/:id/priorities/:priorityId/verify', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const parsed = VerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    const target = mission.priorities.find((p) => p.id === req.params.priorityId);
    if (!target) {
      res.status(404).json({ error: 'Priority item not found.' });
      return;
    }

    const now = new Date().toISOString();
    const status = parsed.data.verificationStatus as VerificationStatus;
    const updated: Mission = {
      ...mission,
      updatedAt: now,
      priorities: mission.priorities.map((p) =>
        p.id === target.id ? { ...p, verificationStatus: status } : p
      ),
      timeline: [
        ...mission.timeline,
        {
          id: `evt-ver-${Date.now()}`,
          timestamp: now,
          actor: 'Duty Analyst',
          title: `Verification Updated: ${target.zoneName}`,
          detail: `Status set to "${status.replace('_', ' ')}".`,
          severity: status === 'verified' ? 'success' : 'info',
        },
      ],
    };
    missions.set(updated.id, updated);
    res.json({ mission: updated });
  });

  app.patch('/api/missions/:id/resources/:resourceId/assign', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const parsed = AssignResourceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assignment payload.' });
      return;
    }
    const zoneId = parsed.data.zoneId;
    const now = new Date().toISOString();
    const updated: Mission = {
      ...mission,
      updatedAt: now,
      resources: mission.resources.map((r) =>
        r.id === req.params.resourceId
          ? {
              ...r,
              assignedZoneId: zoneId,
              status: zoneId ? 'assigned_simulation' : 'available_sample',
            }
          : r
      ),
    };
    missions.set(updated.id, updated);
    res.json({ mission: updated });
  });

  app.patch('/api/missions/:id/responses/:responseId/review', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const parsed = ReviewResponseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid response review payload.' });
      return;
    }
    const target = mission.responseOptions.find(
      (r) => r.id === req.params.responseId
    );
    if (!target) {
      res.status(404).json({ error: 'Response recommendation not found.' });
      return;
    }
    const now = new Date().toISOString();
    const updated: Mission = {
      ...mission,
      updatedAt: now,
      responseOptions: mission.responseOptions.map((r) =>
        r.id === target.id
          ? {
              ...r,
              reviewStatus: parsed.data.reviewStatus,
              humanNotes:
                parsed.data.humanNotes !== undefined
                  ? parsed.data.humanNotes
                  : r.humanNotes,
            }
          : r
      ),
      timeline: [
        ...mission.timeline,
        {
          id: `evt-resp-${Date.now()}`,
          timestamp: now,
          actor: 'Human Planner',
          title: `Response Option ${parsed.data.reviewStatus.toUpperCase()}: ${target.title}`,
          detail: parsed.data.humanNotes?.trim()
            ? parsed.data.humanNotes.trim()
            : `Planner set review status to ${parsed.data.reviewStatus}.`,
          severity: parsed.data.reviewStatus === 'approved' ? 'success' : 'info',
        },
      ],
    };
    missions.set(updated.id, updated);
    res.json({ mission: updated });
  });

  app.get('/api/missions/:id/export/csv', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const csv = missionToCsv(mission);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rescuelens-${mission.id}-${mission.activeScenario}.csv"`
    );
    res.send(csv);
  });

  app.get('/api/missions/:id/export/geojson', (req, res) => {
    const mission = missions.get(req.params.id);
    if (!mission) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    const geojson = missionToGeoJson(mission);
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rescuelens-${mission.id}-${mission.activeScenario}.geojson"`
    );
    res.send(JSON.stringify(geojson, null, 2));
  });

  // Production static serving fallback if built (non-serverless)
  const distDir = path.join(ROOT_DIR, 'dist');
  if (!process.env.VERCEL && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Safe error handler (Multer / JSON / validation errors)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(400).json({ error: message });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const port = Number(process.env.PORT ?? 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(`RescueLens API listening on http://localhost:${port}`);
  });
}
