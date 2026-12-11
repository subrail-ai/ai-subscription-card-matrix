import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  hasSubstantiveTelemetryChange,
  normalizeTelemetrySnapshot,
  syncTelemetry
} from '../scripts/sync-telemetry.mjs';
import { computeBillingBuffer, diagnoseDeclineCode } from '../src/diagnostics.mjs';
import { runDiagnoseCli } from '../bin/diagnose.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseCsv(csvText) {
  const lines = csvText.trim().split(/\r?\n/);
  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const headers = parseLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseLine(line);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    return row;
  });
}

test('Compatibility JSON and CSV are strictly consistent and cover all 15+ core AI platforms', async () => {
  const jsonRaw = await fs.readFile(path.join(REPO_ROOT, 'data', 'ai-billing-compatibility-2026.json'), 'utf8');
  const csvRaw = await fs.readFile(path.join(REPO_ROOT, 'data', 'ai-billing-compatibility-2026.csv'), 'utf8');

  const jsonData = JSON.parse(jsonRaw);
  const csvRows = parseCsv(csvRaw);

  assert.ok(Array.isArray(jsonData.services));
  assert.ok(jsonData.services.length >= 15);
  assert.equal(jsonData.services.length, csvRows.length);

  const requiredIds = [
    'chatgpt_plus_team',
    'claude_pro_max',
    'cursor_pro_business',
    'gemini_advanced_ultra',
    'supergrok',
    'midjourney',
    'windsurf',
    'suno',
    'devin',
    'nous_hermes',
    'runway',
    'elevenlabs',
    'openai_api',
    'anthropic_api',
    'perplexity_pro'
  ];
  const ids = new Set(jsonData.services.map((s) => s.service_id));
  for (const id of requiredIds) {
    assert.ok(ids.has(id), `Missing required service_id: ${id}`);
  }

  for (let i = 0; i < jsonData.services.length; i += 1) {
    const j = jsonData.services[i];
    const c = csvRows[i];
    assert.equal(c.service_id, j.service_id);
    assert.equal(c.service_name, j.service_name);
    assert.equal(c.category, j.category);
    assert.equal(c.billing_prepay_supported, String(j.billing_prepay_supported));
    assert.equal(c.requires_3ds, j.requires_3ds);
    assert.equal(c.avs_check_level, j.avs_check_level);
    assert.equal(Number(c.tax_fx_buffer_pct), j.tax_fx_buffer_pct);
    assert.equal(c.recommended_fulfillment, j.recommended_fulfillment);
    assert.equal(c.primary_sku_code, j.primary_sku_code);
    assert.equal(c.fallback_sku_code, j.fallback_sku_code);
    assert.equal(Number(c.wholesale_usd), j.wholesale_usd);
    assert.equal(c.live_status, j.live_status);
    assert.equal(c.bin_tier_mask, j.bin_tier_mask);
    assert.equal(c.auto_cancel_renewal, String(j.auto_cancel_renewal));
    assert.equal(c.reusable_accounts_per_card, j.reusable_accounts_per_card);
    assert.equal(Number(c.amortized_open_fee_std_usd), j.amortized_open_fee_std_usd);
    assert.equal(Number(c.amortized_open_fee_svip_usd), j.amortized_open_fee_svip_usd);
    assert.equal(c.billing_notes, j.billing_notes);
  }
});

test('sync-telemetry strips updated_at and p95_ms jitter to prevent noisy GitHub commits', async () => {
  const channelsA = {
    window: 'rolling_30d_plus_live_probe',
    updated_at: '2026-12-10T10:00:00.000Z',
    online_count: 6,
    total_protocols: 7,
    total_skus: 37,
    inventory_ready_skus: 19,
    channels: [
      { id: 'grok', code: 'GRK', name: 'SuperGrok', status: 'operational', p95_ms: 1590, sku_count: 5, auto_cancel_renewal_supported: true, credential_hint: 'Session Token' },
      { id: 'chatgpt', code: 'GPT', name: 'ChatGPT Plus', status: 'operational', p95_ms: 1710, sku_count: 8, auto_cancel_renewal_supported: true, credential_hint: 'Session JSON' }
    ]
  };
  const channelsB = {
    window: 'rolling_30d_plus_live_probe',
    updated_at: '2026-12-14T04:17:00.000Z',
    online_count: 6,
    total_protocols: 7,
    total_skus: 37,
    inventory_ready_skus: 19,
    channels: [
      { id: 'chatgpt', code: 'GPT', name: 'ChatGPT Plus', status: 'operational', p95_ms: 2180, sku_count: 8, auto_cancel_renewal_supported: true, credential_hint: 'Session JSON' },
      { id: 'grok', code: 'GRK', name: 'SuperGrok', status: 'operational', p95_ms: 1205, sku_count: 5, auto_cancel_renewal_supported: true, credential_hint: 'Session Token' }
    ]
  };
  const binsA = [
    { updated_at: '2026-12-10T10:00:00.000Z', recommendation: { scene: 'cursor', label: 'Cursor Pro', bin_mask: '4865-····', wilson_lower_bound: 0.9895, fx_buffer_pct: 10, default_amount_usd: 20, auto_reclaim_hours: 72, merchant_lock_domain: 'cursor.com' } }
  ];
  const binsB = [
    { updated_at: '2026-12-14T04:17:00.000Z', recommendation: { scene: 'cursor', label: 'Cursor Pro', bin_mask: '4865-····', wilson_lower_bound: 0.9901, fx_buffer_pct: 10, default_amount_usd: 20, auto_reclaim_hours: 72, merchant_lock_domain: 'cursor.com' } }
  ];

  const snapA = normalizeTelemetrySnapshot(channelsA, binsA);
  const snapB = normalizeTelemetrySnapshot(channelsB, binsB);
  assert.equal(hasSubstantiveTelemetryChange(snapA, snapB), false);
  assert.equal(JSON.stringify(snapA).includes('updated_at'), false);
  assert.equal(JSON.stringify(snapA).includes('p95_ms'), false);

  // Substantive change (fx_buffer_pct or status or bin_mask) MUST trigger change detection
  const binsChanged = [
    { updated_at: '2026-12-14T04:17:00.000Z', recommendation: { scene: 'cursor', label: 'Cursor Pro', bin_mask: '4865-····', fx_buffer_pct: 8, default_amount_usd: 20, auto_reclaim_hours: 72, merchant_lock_domain: 'cursor.com' } }
  ];
  const snapChanged = normalizeTelemetrySnapshot(channelsB, binsChanged);
  assert.equal(hasSubstantiveTelemetryChange(snapA, snapChanged), true);

  // End-to-end syncTelemetry --check + write idempotency test in temp dir
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'subrail-matrix-sync-'));
  try {
    const snapFile = path.join(tmpDir, 'live-channel-snapshot.json');
    let currentChannels = channelsA;
    let currentBins = binsA;
    const mockFetch = async (url) => {
      if (url.includes('/telemetry/channels')) {
        return { ok: true, status: 200, json: async () => currentChannels };
      }
      return { ok: true, status: 200, json: async () => currentBins[0] };
    };

    const logs = [];
    const first = await syncTelemetry({ snapshotPath: snapFile, fetchImpl: mockFetch, log: (m) => logs.push(m) });
    assert.equal(first.changed, true);
    assert.equal(logs.at(-1), 'CHANGES_DETECTED=true');

    // Second run with volatile timestamp/p95_ms change only -> CHANGES_DETECTED=false
    currentChannels = channelsB;
    currentBins = binsB;
    const second = await syncTelemetry({ snapshotPath: snapFile, checkOnly: true, fetchImpl: mockFetch, log: (m) => logs.push(m) });
    assert.equal(second.changed, false);
    assert.equal(logs.at(-1), 'CHANGES_DETECTED=false');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Offline Stripe decline diagnostics CLI and billing FX/tax buffer calculator', async () => {
  const known = diagnoseDeclineCode('do_not_honor');
  assert.equal(known.known, true);
  assert.equal(known.retry_same_card, false);
  assert.equal(known.category, 'issuer_rejection');

  const unknown = diagnoseDeclineCode('unknown_code_xyz');
  assert.equal(unknown.known, false);
  assert.ok(Array.isArray(unknown.known_codes) && unknown.known_codes.length >= 8);

  const buf = await computeBillingBuffer({
    serviceId: 'cursor_pro_business',
    faceUsd: 20,
    accountsPerCard: 5,
    openFeeUsd: 2.6
  });
  assert.equal(buf.recommended_card_load_usd, 22);
  assert.equal(buf.amortized_open_fee_per_account_usd, 0.52);

  const logsA = [];
  await runDiagnoseCli(['insufficient_funds', '--json'], (m) => logsA.push(m));
  const parsedA = JSON.parse(logsA.join('\n'));
  assert.equal(parsedA.code, 'insufficient_funds');
  assert.equal(parsedA.retry_same_card, true);

  const logsB = [];
  await runDiagnoseCli(['buffer', '--service', 'cursor_pro_business', '--face', '20', '--json'], (m) => logsB.push(m));
  const parsedB = JSON.parse(logsB.join('\n'));
  assert.equal(parsedB.recommended_card_load_usd, 22);
  assert.equal(parsedB.amortized_open_fee_per_account_usd, 0.52);
});

test('Zero 6-digit BINs and cleanroom compliance across all repository files', async () => {
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files = [];
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        files.push(...(await walk(full)));
      } else {
        files.push(full);
      }
    }
    return files;
  }

  const allFiles = await walk(REPO_ROOT);
  assert.ok(allFiles.length >= 10);
  for (const file of allFiles) {
    const content = await fs.readFile(file, 'utf8');
    // Strictly forbid any 6-digit number (ensures no full 6-digit BIN anywhere)
    assert.equal(/\b\d{6}\b/.test(content), false, `6-digit number/BIN found in ${path.relative(REPO_ROOT, file)}`);
    assert.equal(/\bsk_live_[0-9a-zA-Z]{6,}\b/.test(content), false, `Live API key found in ${path.relative(REPO_ROOT, file)}`);
    assert.equal(/\b(?:25[0-5]|2[0-4]\d|[01]?\d\d?)(?:\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)){3}\b/.test(content), false, `IPv4 literal found in ${file}`);
    assert.equal(/\b0x[0-9a-fA-F]{40}\b/.test(content), false, `EVM wallet found in ${file}`);
    assert.equal(/\bT[1-9A-HJ-NP-Za-km-z]{33}\b/.test(content), false, `TRON wallet found in ${file}`);
  }
});
