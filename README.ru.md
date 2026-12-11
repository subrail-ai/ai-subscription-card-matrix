<p align="center">
  <img src="./assets/logo.svg" width="84" alt="AI Subscription Card Matrix" />
</p>

<h1 align="center">ai-subscription-card-matrix</h1>

<p align="center">
  <strong>Матрица совместимости оплаты ИИ-подписок (JSON/CSV) и офлайн-диагностика кодов отклонения Stripe</strong>
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.ru.md">Русский</a>
</p>

---

## Обзор

Репозиторий содержит структурированный открытый датасет совместимости для 16 ИИ-платформ (`data/ai-billing-compatibility-2026.json` и `.csv`) и офлайн CLI-инструмент (`bin/diagnose.mjs`) для разбора кодов отклонения Stripe (`do_not_honor`, `insufficient_funds`, `incorrect_zip`, `card_velocity_exceeded`) и расчёта FX/налогового буфера (`+8%..+10%`).

```bash
npx -y @subrail/ai-subscription-card-matrix do_not_honor
npx -y @subrail/ai-subscription-card-matrix buffer --service cursor_pro_business --face 20 --accounts 5
```

Бесплатная песочница **$500 и живая телеметрия BIN** по email (без карты): <https://subrailapi.com/login?lang=ru&utm_source=github_matrix>

```bash
node bin/diagnose.mjs do_not_honor
node bin/diagnose.mjs buffer --service cursor_pro_business --face 20 --accounts 5
npm test
```

## Лицензия

[MIT](./LICENSE)
