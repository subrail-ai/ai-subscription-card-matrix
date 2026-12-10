import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_API_BASE = 'https://subrailapi.com/v1';
const DEFAULT_SNAPSHOT_PATH = path.resolve(__dirname, '..', 'data', 'live-channel-snapshot.json');
const SCENES = ['cursor', 'midjourney', 'windsurf', 'suno'];

/**
 * Strip volatile jitter (`updated_at`, `p95_ms`, `wilson_lower_bound` float noise)
 * and retain substantive operational/BIN/FX fields so automated sync never causes fake diffs.
 */
export function normalizeTelemetrySnapshot(channelsPayload, binPayloads = []) {
  const channels = [...(channelsPayload?.channels || [])]
    .map((ch) => ({
      id: ch.id,
      code: ch.code,
      name: ch.name,
      status: ch.status,
      sku_count: ch.sku_count,
      auto_cancel_renewal_supported: Boolean(ch.auto_cancel_renewal_supported),
      credential_hint: ch.credential_hint || ''
    }))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const card_scenes = [...binPayloads]
    .map((item) => {
      const rec = item?.recommendation || item;
      return {
        scene: rec.scene,
        label: rec.label,
        bin_mask: rec.bin_mask,
        fx_buffer_pct: rec.fx_buffer_pct,
        default_amount_usd: rec.default_amount_usd,
        auto_reclaim_hours: rec.auto_reclaim_hours,
        merchant_lock_domain: rec.merchant_lock_domain
      };
    })
    .sort((a, b) => String(a.scene).localeCompare(String(b.scene)));

  return {
    schema_version: '1.0',
    source: 'https://subrailapi.com/v1/telemetry',
    summary: {
      online_count: channelsPayload?.online_count ?? 0,
      total_protocols: channelsPayload?.total_protocols ?? channels.length,
      total_skus: channelsPayload?.total_skus ?? 0,
      inventory_ready_skus: channelsPayload?.inventory_ready_skus ?? 0
    },
    channels,
    card_scenes
  };
}

/**
 * Compare normalized telemetry snapshots ignoring volatile timestamps/latency jitter.
 */
export function hasSubstantiveTelemetryChange(previousSnapshot, nextSnapshot) {
  if (!previousSnapshot) return true;
  return JSON.stringify(previousSnapshot) !== JSON.stringify(nextSnapshot);
}

/**
 * Fetch live SubRail telemetry endpoints, strip jitter, compare against snapshot file, and optionally update.
 */
export async function syncTelemetry({
  apiBase = DEFAULT_API_BASE,
  snapshotPath = DEFAULT_SNAPSHOT_PATH,
  checkOnly = false,
  fetchImpl = globalThis.fetch,
  log = console.log
} = {}) {
  const base = apiBase.replace(/\/+$/, '');
  const [channelsRes, ...binResponses] = await Promise.all([
    fetchImpl(`${base}/telemetry/channels`),
    ...SCENES.map((scene) => fetchImpl(`${base}/telemetry/bins?scene=${encodeURIComponent(scene)}`))
  ]);

  if (!channelsRes.ok) {
    throw new Error(`GET /telemetry/channels failed with HTTP ${channelsRes.status}`);
  }
  const channelsJson = await channelsRes.json();
  const binJsons = [];
  for (const res of binResponses) {
    if (!res.ok) {
      throw new Error(`GET /telemetry/bins failed with HTTP ${res.status}`);
    }
    binJsons.push(await res.json());
  }

  const normalized = normalizeTelemetrySnapshot(channelsJson, binJsons);

  let existing = null;
  try {
    const raw = await fs.readFile(snapshotPath, 'utf8');
    existing = JSON.parse(raw);
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }

  const changed = hasSubstantiveTelemetryChange(existing, normalized);
  if (changed && !checkOnly) {
    await fs.mkdir(path.dirname(snapshotPath), { recursive: true });
    await fs.writeFile(snapshotPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
  }

  log(`CHANGES_DETECTED=${changed ? 'true' : 'false'}`);
  return { changed, snapshot: normalized, checkOnly };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const checkOnly = process.argv.includes('--check');
  await syncTelemetry({ checkOnly });
}
