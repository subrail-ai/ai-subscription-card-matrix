<p align="center">
  <img src="./assets/logo.svg" width="84" alt="AI Subscription Card Matrix" />
</p>

<h1 align="center">ai-subscription-card-matrix</h1>

<p align="center">
  <strong>Open 2026 AI Subscription Billing Matrix, Masked BIN Dataset &amp; Offline Stripe Decline Diagnostic CLI</strong><br/>
  <sub>2026 主流 AI 订阅支付兼容矩阵 · Stripe 拒付原因离线诊断 (`decline_code`) · FX 税费缓冲与单卡多号均摊测算工具</sub>
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./data/ai-billing-compatibility-2026.json">JSON Dataset</a> ·
  <a href="./data/ai-billing-compatibility-2026.csv">CSV Dataset</a> ·
  <a href="./llms.txt">llms.txt</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A520.0%20ESM-0A0B0E?style=flat-square" alt="Node 20+" />
  <img src="https://img.shields.io/badge/CLI-100%25%20Offline%20Usable-16A34A?style=flat-square" alt="Offline CLI" />
  <img src="https://img.shields.io/badge/Dataset-16%20AI%20Platforms-1D4ED8?style=flat-square" alt="16 AI Platforms" />
  <img src="https://img.shields.io/badge/License-MIT-33415A?style=flat-square" alt="MIT License" />
</p>

---

## Overview

**`ai-subscription-card-matrix`** maintains an open, structured JSON/CSV reference dataset (`data/ai-billing-compatibility-2026.json` and `data/ai-billing-compatibility-2026.csv`) covering **16 mainstream AI subscriptions & API billing consoles**, paired with a **zero-dependency offline Stripe `decline_code` diagnostician and billing buffer CLI** (`bin/diagnose.mjs`).

No API keys or network requests are required to run diagnostics or inspect compatibility schemas locally.

---

## Quick Start (100% Offline CLI)

```bash
git clone https://github.com/subrail-ai/ai-subscription-card-matrix.git
cd ai-subscription-card-matrix

# 1. Diagnose a Stripe / issuer decline_code completely offline
node bin/diagnose.mjs do_not_honor
node bin/diagnose.mjs insufficient_funds --json
node bin/diagnose.mjs --list

# 2. Calculate recommended card load (+8% to +10% FX/tax cushion) and 5-account open fee amortization
node bin/diagnose.mjs buffer --service cursor_pro_business --face 20 --accounts 5 --open-fee 2.60

# 3. Verify dataset integrity & zero-leak compliance
npm test
```

Via `npx` (zero-install offline diagnostics & buffer math):

```bash
npx -y @subrail/ai-subscription-card-matrix do_not_honor
npx -y @subrail/ai-subscription-card-matrix buffer --service cursor_pro_business --face 20
```

Or install globally:

```bash
npm install -g @subrail/ai-subscription-card-matrix
subrail-diagnose do_not_honor
```

Need live BIN telemetry and a free **$500 sandbox key (`sk_test_*`)**? Sign up with email (no card required): <https://subrailapi.com/login?lang=en&utm_source=github_matrix>

---

## Covered Offline Decline Codes (`src/diagnostics.mjs`)

- `do_not_honor` — Cross-border MCC or issuer BIN trust rejection
- `insufficient_funds` — Pre-auth shortfall caused by missing +8% to +10% FX/tax buffer
- `card_velocity_exceeded` — Rapid repeat authorizations on a single card
- `authentication_required` — Unhandled 3DS2 challenge during headless checkout
- `incorrect_zip` — Strict AVS postal code mismatch (`cursor.com`, `midjourney.com`, OpenAI/Anthropic API)
- `currency_not_supported` · `fraudulent` · `try_again_later` · `generic_decline` · `expired_card`

---

## Fulfillment Rail Classification

| Fulfillment Type | Target Platforms | Technical Behavior |
| :--- | :--- | :--- |
| **`direct_topup`** | ChatGPT, Claude, Gemini, Grok, Devin, Nous Hermes | Preflight checks account eligibility before debit (`$0` debit when already active). Note: Claude & Devin require manual renewal cancellation. |
| **`disposable_card_72h`** | Cursor, Midjourney, Windsurf, Suno, OpenAI API, Anthropic API | Enforces single-merchant lock, +8% to +10% FX/tax cushion, and multi-use amortization (`5–6` accounts per active card at `$0` recharge fee). |
| **`atomic_inventory`** | Runway, ElevenLabs, Perplexity Pro | Atomic stock lock to prevent overselling on fixed inventory vouchers. |

---

## Files & Telemetry Sync

- `data/ai-billing-compatibility-2026.json` & `.csv` — 16-platform reference schema (strictly excludes full 6-digit BIN numbers; only 4-digit masked prefixes such as `4865-····`).
- `data/live-channel-snapshot.json` — Sanitized snapshot normalized via `scripts/sync-telemetry.mjs` (strips volatile latency/timestamp jitter before commits).
- `bin/diagnose.mjs` & `src/diagnostics.mjs` — Offline decline-code diagnosis and buffer calculator.
- `llms.txt` — Structured context summary for coding agents.

## License

[MIT](./LICENSE)
