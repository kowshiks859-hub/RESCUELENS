import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../server/index.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('RescueLens Express API', () => {
  it('returns health, scenarios, and initial illustrative flood mission', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = await healthRes.json();
    expect(health.ok).toBe(true);
    expect(health.scenarios).toHaveLength(5);

    const missionsRes = await fetch(`${baseUrl}/api/missions`);
    expect(missionsRes.status).toBe(200);
    const { missions } = await missionsRes.json();
    expect(missions.length).toBeGreaterThanOrEqual(1);
    expect(missions[0].isIllustrativeSample).toBe(true);
  });

  it('returns 404 for unknown mission and 400 for invalid scenario ID', async () => {
    const notFound = await fetch(`${baseUrl}/api/missions/nonexistent-id`);
    expect(notFound.status).toBe(404);

    const badScenario = await fetch(
      `${baseUrl}/api/missions/mission-riverbend-sample/scenario`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId: 'invalid_scenario' }),
      }
    );
    expect(badScenario.status).toBe(400);
  });

  it('rejects unsupported file upload types safely', async () => {
    const form = new FormData();
    form.append('name', 'Bad File Test');
    form.append('disasterType', 'flood');
    form.append(
      'files',
      new Blob(['<script>alert(1)</script>'], { type: 'text/html' }),
      'payload.html'
    );

    const res = await fetch(`${baseUrl}/api/missions`, {
      method: 'POST',
      body: form,
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Unsupported file type');
  });

  it('serves working CSV and GeoJSON exports for the sample mission', async () => {
    const csvRes = await fetch(
      `${baseUrl}/api/missions/mission-riverbend-sample/export/csv`
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    const csvBody = await csvRes.text();
    expect(csvBody).toContain('priority_rank');

    const geoRes = await fetch(
      `${baseUrl}/api/missions/mission-riverbend-sample/export/geojson`
    );
    expect(geoRes.status).toBe(200);
    const geoBody = await geoRes.json();
    expect(geoBody.type).toBe('FeatureCollection');
    expect(geoBody.features.length).toBeGreaterThan(0);
  });

  it('allows human review approval and note updates on response recommendations', async () => {
    const res = await fetch(
      `${baseUrl}/api/missions/mission-riverbend-sample/responses/resp-zone-elm-terrace/review`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewStatus: 'approved',
          humanNotes: 'Approved pending boat launch check.',
        }),
      }
    );
    expect(res.status).toBe(200);
    const { mission } = await res.json();
    const updatedOpt = mission.responseOptions.find(
      (r: { id: string }) => r.id === 'resp-zone-elm-terrace'
    );
    expect(updatedOpt.reviewStatus).toBe('approved');
    expect(updatedOpt.humanNotes).toBe('Approved pending boat launch check.');
  });
});
