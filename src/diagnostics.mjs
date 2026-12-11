import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MATRIX_PATH = path.resolve(__dirname, '..', 'data', 'ai-billing-compatibility-2026.json');

export const STRIPE_DECLINE_CATALOG = Object.freeze({
  do_not_honor: {
    code: 'do_not_honor',
    severity: 'high',
    category: 'issuer_rejection',
    root_cause: 'Issuing bank BIN trust score or cross-border MCC risk check rejected authorization.',
    remediation: 'Switch to a residential/US-TierA BIN aligned with the merchant region, avoid rapid consecutive retries on the same BIN, and lock one card per account group.',
    retry_same_card: false
  },
  insufficient_funds: {
    code: 'insufficient_funds',
    severity: 'medium',
    category: 'fx_tax_shortfall',
    root_cause: 'Authorized card limit was below actual charge after state sales tax or dynamic FX settlement markup (common when provisioning exact $20.00 face value for $20.00 plans).',
    remediation: 'Add +8% to +10% FX/tax cushion (e.g., load $22.00 for $20.00 plans) before submitting checkout.',
    retry_same_card: true
  },
  card_velocity_exceeded: {
    code: 'card_velocity_exceeded',
    severity: 'high',
    category: 'rate_limit',
    root_cause: 'Single card attempted too many authorizations within a short window or exceeded merchant reuse velocity limits.',
    remediation: 'Cap active reuse at 5-6 accounts per card with staggered checkouts (>=60s spacing), or rotate to a fresh card rail.',
    retry_same_card: false
  },
  authentication_required: {
    code: 'authentication_required',
    severity: 'medium',
    category: '3ds_challenge',
    root_cause: 'Merchant invoked 3DS2 challenge and headless HTTP request lacked OTP relay or interactive challenge completion.',
    remediation: 'Use a card rail with webhook 3DS OTP forwarding, route through preflight direct top-up, or fall back to atomic inventory.',
    retry_same_card: true
  },
  incorrect_zip: {
    code: 'incorrect_zip',
    severity: 'medium',
    category: 'avs_mismatch',
    root_cause: 'Billing postal code failed merchant strict AVS check (common on Cursor, Midjourney, Runway, ElevenLabs, OpenAI/Anthropic API).',
    remediation: 'Align card billing address ZIP/country with tax-free US state (e.g., DE/OR/MT) matching the BIN country.',
    retry_same_card: true
  },
  currency_not_supported: {
    code: 'currency_not_supported',
    severity: 'low',
    category: 'currency_mismatch',
    root_cause: 'Virtual card currency or cross-border corridor disallowed the merchant billing currency.',
    remediation: 'Provision USD-settled cards for US/global Stripe checkouts or switch to regional direct top-up.',
    retry_same_card: false
  },
  fraudulent: {
    code: 'fraudulent',
    severity: 'critical',
    category: 'radar_block',
    root_cause: 'Stripe Radar or AI merchant anti-abuse flagged device fingerprint, clean-room IP drift, or recycled BIN velocity.',
    remediation: 'Stop immediately on this card and account; do not retry the card (5 consecutive declines auto-burn cards). Inspect proxy exit consistency before retrying with fresh credentials.',
    retry_same_card: false
  },
  try_again_later: {
    code: 'try_again_later',
    severity: 'low',
    category: 'transient',
    root_cause: 'Temporary issuer gateway timeout or upstream processing delay.',
    remediation: 'Wait 30-60s and check payment intent status before rotating idempotency keys to avoid duplicate debits.',
    retry_same_card: true
  },
  generic_decline: {
    code: 'generic_decline',
    severity: 'medium',
    category: 'unspecified_decline',
    root_cause: 'Unclassified card decline returned without detail.',
    remediation: 'Inspect BIN compatibility matrix (`avs_check_level`, `requires_3ds`, `tax_fx_buffer_pct`) and rotate to verified Tier-A BIN or direct protocol rail.',
    retry_same_card: false
  },
  expired_card: {
    code: 'expired_card',
    severity: 'medium',
    category: 'card_lifecycle',
    root_cause: 'Virtual card exceeded its 72-hour lifecycle or expiration date.',
    remediation: 'Issue a fresh 72h card or recharge an active non-expired card.',
    retry_same_card: false
  }
});

/**
 * Offline diagnostic lookup for Stripe/issuer decline_code values.
 */
export function diagnoseDeclineCode(rawCode) {
  const code = String(rawCode || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (STRIPE_DECLINE_CATALOG[code]) {
    return {
      known: true,
      ...STRIPE_DECLINE_CATALOG[code]
    };
  }
  return {
    known: false,
    code: code || 'unknown',
    severity: 'medium',
    category: 'unmapped',
    root_cause: 'Decline code is not in the core 10 AI billing patterns.',
    remediation: 'Verify FX cushion (+10%), AVS ZIP match, and avoid >3 retries on a single card to prevent velocity freezes.',
    retry_same_card: false,
    known_codes: Object.keys(STRIPE_DECLINE_CATALOG)
  };
}

/**
 * Compute required authorized card limit (with FX/tax cushion) and amortized open fee
 * across N accounts from data/ai-billing-compatibility-2026.json.
 */
export async function computeBillingBuffer({
  serviceId,
  faceUsd = null,
  accountsPerCard = 5,
  openFeeUsd = 2.60,
  matrixPath = MATRIX_PATH
} = {}) {
  const raw = JSON.parse(await fs.readFile(matrixPath, 'utf8'));
  const services = Array.isArray(raw.services) ? raw.services : [];
  const cleanQuery = String(serviceId || '').trim().toLowerCase();
  const match =
    services.find((s) => s.service_id === cleanQuery) ||
    services.find((s) => s.service_name.toLowerCase().includes(cleanQuery));

  if (!match) {
    throw new Error(`Unknown AI service "${serviceId}". Available: ${services.map((s) => s.service_id).join(', ')}`);
  }

  const baseUsd = Number(faceUsd ?? match.wholesale_usd ?? 20);
  const bufferPct = Number(match.tax_fx_buffer_pct ?? 10);
  const authorizedUsd = Number((baseUsd * (1 + bufferPct / 100)).toFixed(2));
  const accts = Math.max(1, Math.min(20, Math.trunc(Number(accountsPerCard) || 5)));
  const isDirectOnly = match.recommended_fulfillment === 'direct_topup';
  const amortizedFee = isDirectOnly ? 0 : Number((Number(openFeeUsd) / accts).toFixed(2));

  return {
    service_id: match.service_id,
    service_name: match.service_name,
    recommended_fulfillment: match.recommended_fulfillment,
    avs_check_level: match.avs_check_level,
    requires_3ds: match.requires_3ds,
    base_plan_usd: Number(baseUsd.toFixed(2)),
    tax_fx_buffer_pct: bufferPct,
    recommended_card_load_usd: authorizedUsd,
    accounts_per_card: accts,
    card_open_fee_usd: isDirectOnly ? 0 : Number(Number(openFeeUsd).toFixed(2)),
    amortized_open_fee_per_account_usd: amortizedFee,
    auto_cancel_renewal: Boolean(match.auto_cancel_renewal),
    notes: match.billing_notes
  };
}
