# RescueLens

**See the impact. Understand the urgency.**

RescueLens is a disaster assessment and emergency response prioritization workstation prototype built for the **PromptWars × TechSpark** challenge (*Agentic AI-Powered Disaster Assessment and Emergency Response System*).

## Architecture

- **Frontend (`src/`)**: React 18, TypeScript, Vite, Tailwind CSS, Leaflet (with offline-safe vector grid + optional dark map tiles), Recharts, Framer Motion, Lucide Icons.
- **Backend (`server/`)**: Node.js + Express + TypeScript, Multer upload validation, Zod schema validation.
- **Modular Agents (`server/agents/`)**:
  1. `visionAgent.ts` — Structured object detection & Zod validation.
  2. `damageAssessmentAgent.ts` — Damage indicator interpretation with explicit uncertainty & claim guardrails.
  3. `geospatialAgent.ts` — Deterministic GNSS + camera orientation projection (`metadata_derived`, `estimated`, `illustrative_sample`, `unavailable`) and 10m target error evaluation.
  4. `spatialReasoningAgent.ts` — Haversine proximity analysis against roads, bridges, and critical facilities.
  5. `priorityAgent.ts` — **Priority Evidence Engine** separating Potential Impact from Evidence Confidence, flagging high-impact uncertain signals for verification, and supporting **Priority Shift** scenario recomputation.
  6. `responsePlanningAgent.ts` — Access-constraint-aware response suggestions paired with illustrative sample resources.
- **Exports (`server/services/exportService.ts`)**: Valid RFC-4180 CSV (with formula injection neutralization) and GeoJSON `FeatureCollection` (omitting un-georeferenced detections).

## Running Locally

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:3001`

## Testing & Verification

```bash
npm test
npm run typecheck
npm run build
```

> **Note on Prototype & Sample Data**: All sample mission imagery, coordinates, and staged resources are clearly labeled as illustrative prototype data and are never presented as live satellite, GNSS, or active emergency dispatch telemetry.
