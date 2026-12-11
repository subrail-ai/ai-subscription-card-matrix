#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { STRIPE_DECLINE_CATALOG, computeBillingBuffer, diagnoseDeclineCode } from '../src/diagnostics.mjs';

function parseFlags(argv) {
  const opts = { json: false, service: '', face: null, accounts: 5, openFee: 2.60, code: '', list: false };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--list') opts.list = true;
    else if (a === '--service') opts.service = argv[++i];
    else if (a === '--face') opts.face = Number(argv[++i]);
    else if (a === '--accounts') opts.accounts = Number(argv[++i]);
    else if (a === '--open-fee') opts.openFee = Number(argv[++i]);
    else if (a === '--code') opts.code = argv[++i];
    else if (!a.startsWith('-')) positional.push(a);
  }
  return { opts, positional };
}

export async function runDiagnoseCli(argv = process.argv.slice(2), log = console.log) {
  const { opts, positional } = parseFlags(argv);
  const cmd = positional[0] || '';

  if (opts.list || cmd === 'list') {
    const payload = { decline_codes: Object.keys(STRIPE_DECLINE_CATALOG) };
    log(opts.json ? JSON.stringify(payload, null, 2) : `Supported offline decline codes (${payload.decline_codes.length}): ${payload.decline_codes.join(', ')}`);
    return payload;
  }

  if (cmd === 'buffer' || opts.service) {
    const target = opts.service || positional[1] || 'cursor_pro_business';
    const calc = await computeBillingBuffer({
      serviceId: target,
      faceUsd: opts.face,
      accountsPerCard: opts.accounts,
      openFeeUsd: opts.openFee
    });
    if (opts.json) {
      log(JSON.stringify(calc, null, 2));
    } else {
      log(`${calc.service_name} (${calc.service_id}) [${calc.recommended_fulfillment}]`);
      log(`  Recommended Card Load: $${calc.recommended_card_load_usd.toFixed(2)} (base $${calc.base_plan_usd.toFixed(2)} + ${calc.tax_fx_buffer_pct}% FX/tax buffer)`);
      log(`  Amortized Open Fee (${calc.accounts_per_card} accts): $${calc.amortized_open_fee_per_account_usd.toFixed(2)}/acct`);
      log(`  AVS: ${calc.avs_check_level} | 3DS: ${calc.requires_3ds} | Auto-Cancel: ${calc.auto_cancel_renewal}`);
    }
    return calc;
  }

  const targetCode = opts.code || (cmd && cmd !== 'decline' ? cmd : positional[1]) || 'do_not_honor';
  const diag = diagnoseDeclineCode(targetCode);
  if (opts.json) {
    log(JSON.stringify(diag, null, 2));
  } else {
    log(`[${diag.severity.toUpperCase()}] decline_code=${diag.code} (${diag.category})`);
    log(`  Root Cause : ${diag.root_cause}`);
    log(`  Remediation: ${diag.remediation}`);
    log(`  Retry Same Card?: ${diag.retry_same_card ? 'YES (after fix)' : 'NO (rotate card/rail)'}`);
  }
  return diag;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runDiagnoseCli().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
