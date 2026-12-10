# 2026 AI 订阅账单与虚拟卡选品、防拒付兼容性矩阵（中文站长指南）

[English](./README.md) · [简体中文选品指南](./README.zh-CN.md) · [Русская версия](./README.ru.md) · [LLM 索引 (`llms.txt`)](./llms.txt) · [自动化发卡插件仓库](https://github.com/subrail-ai/ai-auto-recharge-faka-plugin)

---

## 一、站长选品铁律：什么时候用直充、什么时候用 72h 虚拟卡、什么时候用现货？

1. **优先走原号直充 (`direct_topup`) — 0 开卡费、拒单 0 扣款**
   - 适用：`ChatGPT Plus`（`GPT_PLUS_1M` `$18.20`）、`Claude Pro`（`CLD_PRO_1M` `$25.50`）、`Gemini AI Pro`（`GEM_PRO_1M` `$24.30`）、`SuperGrok`（`GRK_SUPER_1M` `$35.30`）、`Devin`（`DVN_CORE_1M` `$25.50`）、`Nous Hermes`（`HRM_PRO_1M` `$25.50`）。
   - **关键提醒**：下单前必须通过 `GET /v1/catalog` 过滤 `status === "operational"`。当前 37 款直充 SKU 中有 12 款生产在线，25 款处于 `maintenance`（含 `X Premium` 仅沙盒可测）。另外，`Claude` 与 `Devin` 接口显式返回 `auto_cancel_renewal_supported: false`，前台需提醒买家手动关闭自动续费。

2. **用 72h 可追充场景卡 (`disposable_card_72h`) — 一卡充 5–6 个号，单号开卡成本低至 `$0.22–$0.52`**
   - 适用：`Cursor`（`4865-····`，`cursor.com`）、`Midjourney`（`5319-····`，`midjourney.com`）、`Windsurf`（`4865-····`，`codeium.com`）、`Suno`（`5567-····`，`suno.com`）、`OpenAI API`、`Anthropic API`。
   - **怎么摊薄开卡费？**
     - 标准开卡费 `$2.60/卡`（`$30+` 面额 `$2.85/卡`），随 USDT 累计充值达到 8 档 SVIP 最低降至 **`$1.10/卡`**；
     - 对活卡调用 **`POST /v1/cards/{id}/recharge`（`$5–$500`，单卡上限 `$2,000`）完全免二次开卡费**！
     - 因此 **1 张活卡稳定连续充值 5–6 个号**：标准档单号摊薄 `$2.60 / 5 = $0.52`，满档 SVIP 单号摊薄仅 **`$1.10 / 5 = $0.22`**。
   - **防拒付 / 防扣款失败机制**：
     - 含税州或 Stripe 汇损浮充请严格保留 **`+8%` 至 `+10%` FX 缓冲**（详见 CSV/JSON 的 `tax_fx_buffer_pct` 列）；
     - 累计 **5 次拒付自动销毁**、72 小时到期自动清理卡号并**退回未消耗余额**，彻底杜绝次月续费扣成负账。

3. **高 AVS 严苛平台优先走原子锁现货 (`atomic_inventory`) — 19 款现货 0 超卖**
   - 适用：`Runway`（`INV_RUNWAY_STD_1M` `$11.90`）、`ElevenLabs`（`INV_ELEVEN_CREATOR_1M` `$29.90`）、`Perplexity Pro` 年付码（`INV_PERPLEXITY_PRO_12M` `$29.80`）。

---

## 二、快速接入与实时遥测自检

- 结构化数据：[`data/ai-billing-compatibility-2026.json`](./data/ai-billing-compatibility-2026.json) 与 [`data/ai-billing-compatibility-2026.csv`](./data/ai-billing-compatibility-2026.csv)
- 实时状态快照（无时间戳噪音）：[`data/live-channel-snapshot.json`](./data/live-channel-snapshot.json)
- 免费领 `$500` 沙盒余额（免绑卡）：<https://subrailapi.com/login?ref=github_oss>
- USDT 充值（BEP20/TRC20）永久 **0% 手续费**，`$10` 起充 1–3 分钟入账；同行邀请净充 `≥$100` 且实消 `≥$35` 送双方 **30 天 Super SVIP / Mini VIP**。

```bash
# 检查通道在线状态与公开掩码 BIN 是否有实质变化（剥离 updated_at 与 p95_ms 抖动）
npm run sync:check

# 运行 JSON/CSV 一致性与干净度全检测试
npm test
```

> **第三方商标非关联声明：** 本知识库中提及的所有 AI 平台与卡组织名称均属各自商标权利人所有，仅作账单兼容性与技术履约模式说明之用，不代表官方授权或合作关系。
