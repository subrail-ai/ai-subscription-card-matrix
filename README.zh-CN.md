<p align="center">
  <img src="./assets/logo.svg" width="84" alt="AI Subscription Card Matrix" />
</p>

<h1 align="center">ai-subscription-card-matrix</h1>

<p align="center">
  <strong>2026 主流 AI 订阅支付兼容矩阵（JSON/CSV）与离线 Stripe 拒付诊断 CLI</strong><br/>
  <sub>支持 ChatGPT / Claude / Cursor / Midjourney / Windsurf · `decline_code` 离线排障 · FX 税费缓冲与单卡多号均摊计算</sub>
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./README.ru.md">Русский</a> ·
  <a href="./data/ai-billing-compatibility-2026.json">JSON 数据集</a> ·
  <a href="./data/ai-billing-compatibility-2026.csv">CSV 数据集</a>
</p>

---

## 项目简介

**`ai-subscription-card-matrix`** 收录了 16 家主流 AI 订阅与 API 账单平台的支付兼容性参考数据集（JSON / CSV），并配套 **100% 可离线运行的命令行诊断工具**（`bin/diagnose.mjs`），用于快速排查 Stripe / 发卡行常见 `decline_code` 并测算合理预授权缓冲金额。

## 快速使用（完全离线，无需 API Key）

```bash
# 免安装直接运行 npm 正式包（3 秒诊断 Stripe 拒付代码 & 算清缓冲区）
npx -y @subrail/ai-subscription-card-matrix do_not_honor
npx -y @subrail/ai-subscription-card-matrix buffer --service cursor_pro_business --face 20

# 或本地克隆源码运行测试
git clone https://github.com/subrail-ai/ai-subscription-card-matrix.git
cd ai-subscription-card-matrix

# 1. 离线诊断 Stripe 拒付代码原因与处理建议
node bin/diagnose.mjs do_not_honor
node bin/diagnose.mjs insufficient_funds --json
node bin/diagnose.mjs --list

# 2. 计算 AI 平台 +8%~+10% 汇率税费缓冲及 1 张卡摊 5 个号的均摊开卡成本
node bin/diagnose.mjs buffer --service cursor_pro_business --face 20 --accounts 5 --open-fee 2.60

# 3. 运行数据结构与清理红线校验测试
npm test
```

如需实测实时高通过率卡段与在线发卡，免绑卡邮箱注册即领 **$500 沙箱体验额度**：<https://subrailapi.com/login?utm_source=github_matrix>

## 履约路径选型参考

- **`direct_topup`（协议直充）**：ChatGPT、Claude、Gemini、SuperGrok、Devin、Nous Hermes。零开卡费，支持充前预检；其中 Claude 与 Devin 不支持自动取消次月续费，需提醒买家在账单设置内手动关闭。
- **`disposable_card_72h`（72h 单商户锁定虚拟卡）**：Cursor、Midjourney、Windsurf、Suno、OpenAI/Anthropic API。需要加挂 +8% 至 +10% FX/税费缓冲；单张活跃卡稳定复用 5–6 个账号且二次追充 `0` 费用时，开卡成本显著摊薄。
- **`atomic_inventory`（原子库存凭证）**：Runway、ElevenLabs、Perplexity Pro。使用文件锁或事务扣减避免超卖。

## 开源协议

[MIT](./LICENSE)
