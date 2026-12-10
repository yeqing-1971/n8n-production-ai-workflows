# n8n Production Workflow Linter & AI Automation Blueprints

[![Get 3 Production n8n AI Workflows ($69)](https://img.shields.io/badge/Gumroad-3%20Production%20Workflows%20(%2469)-ff90e8?style=for-the-badge&logo=gumroad)](https://zhuyeqing3.gumroad.com/l/n8n-production-ai-suite)
[![Zero Dependencies](https://img.shields.io/badge/Node.js-Zero%20Dependencies-34d399?style=for-the-badge)](#free-open-source-n8n-workflow-linter-cli)
[![License: MIT](https://img.shields.io/badge/Linter%20License-MIT-38bdf8?style=for-the-badge)](#free-open-source-n8n-workflow-linter-cli)

![Production n8n AI Automation Suite Cover](https://public-files.gumroad.com/7wyq27h3vt1exdt4657sbk5zh6o8)

Most n8n templates break silently in production: missing `retryOnFail` on API calls, syntax typos buried inside `Code` nodes, dangling connections, leaked API keys, and zero global error handling.

This repository gives you:
1. **Free Open-Source CLI (`validate-n8n.mjs`)** — a zero-dependency Node.js static linter to audit any n8n `.json` workflow *before* you deploy it.
2. **Production Architecture Blueprints** for our **[Production n8n AI Automation Suite (3 Battle-Tested Workflows, 53 Nodes)](https://zhuyeqing3.gumroad.com/l/n8n-production-ai-suite)** — built to replace $200+/mo Zapier bills with self-hosted, error-proof n8n automation.

---

## Free Open-Source n8n Workflow Linter CLI

Run it locally with Node.js 18+ (zero `npm install` required):

```bash
node validate-n8n.mjs ./my-workflow.json
```

### What `validate-n8n.mjs` Catches Automatically
- **JSON & Schema Integrity**: Verifies `nodes`, `connections`, `settings.executionOrder === "v1"`, and UUID formatting.
- **Duplicate IDs & Names**: Catches copy-paste node collisions that silently corrupt n8n routing.
- **Broken Connections & Orphan Nodes**: Runs BFS reachability from every trigger node to flag unreachable dead nodes and dangling edges.
- **Code Node JavaScript Syntax**: Compiles every `Code` / `Function` node body via `node:vm` to catch syntax errors pre-deploy.
- **Missing Retry Logic (`retryOnFail`)**: Flags external I/O nodes (HTTP, LLM, HubSpot, Notion, Slack, Email, DB) that will crash on transient 429/5xx errors.
- **Silent Failure Risk**: Warns when non-error workflows lack `settings.errorWorkflow` linkage.
- **Hardcoded Secret Scanner**: Blocks accidental commits of raw `sk-...`, `xoxb-...`, `ghp_...`, or hardcoded `Bearer` tokens (while allowing `{{ $env.* }}`).

### Example Output
```text
[PASS] 01-ai-inbound-lead-qualifier-router.json — 01 - AI Inbound Lead Qualifier & Multi-Channel Router (Production)
  Nodes: 18 | Triggers: 1 | Edges: 18 | Code Nodes: 3 | I/O Retries: 6/6 | Error Handler: YES

[PASS] 02-content-repurposing-engine.json — 02 - Multi-Channel Content Repurposing Engine (X + LinkedIn + Newsletter)
  Nodes: 17 | Triggers: 2 | Edges: 17 | Code Nodes: 4 | I/O Retries: 5/5 | Error Handler: YES

[PASS] 03-webhook-watchdog-error-handler.json — 03 - Webhook Watchdog & Global Error Handler (Production)
  Nodes: 18 | Triggers: 2 | Edges: 16 | Code Nodes: 3 | I/O Retries: 7/7 | Error Handler: YES

Summary: 0 error(s), 0 warning(s).
```

---

## Production n8n AI Automation Suite (53 Nodes · 3 Linked Workflows)

Want the **3 complete, linter-verified, 1-click importable JSON workflows** (with `ENV-TEMPLATE.example` and bilingual EN/ZH setup guide)?

👉 **[Get the Production n8n AI Automation Suite on Gumroad ($69 One-Time)](https://zhuyeqing3.gumroad.com/l/n8n-production-ai-suite)**

```mermaid
flowchart LR
    W1["01 · AI Inbound Lead Qualifier & CRM Router (18 Nodes)"] -->|errorWorkflow| W3["03 · Global Webhook Watchdog & Error Handler (18 Nodes)"]
    W2["02 · Multi-Channel Content Repurposing Engine (17 Nodes)"] -->|errorWorkflow| W3
    W3 --> S["Slack + Feishu + On-Call Email + Dead-Letter Log"]
```

### Included in the Commercial Suite
1. **AI Inbound Lead Qualifier & CRM Router (18 nodes)**  
   Webhook + honeypot spam filter → BYOK OpenAI / Anthropic / Gemini / DeepSeek JSON lead scoring (`retryOnFail`) → safe JSON parser + deterministic heuristic fallback → parallel HubSpot & Notion upsert → rich Slack Block Kit & Feishu card alerts.
2. **Multi-Channel Content Repurposing Engine (17 nodes)**  
   Dual trigger (Webhook — natively accepts JSON pushes from [TableForge Local Pro](https://zhuyeqing3.gumroad.com/l/tableforge-local-pro) — + RSS) → article fetch & HTML chunking → BYOK LLM synthesis into X Thread + LinkedIn post + Newsletter → Notion & Airtable storage + Slack alert.
3. **Global Webhook Watchdog & Error Handler (18 nodes)**  
   Pre-wired via `errorWorkflow` + 15-minute scheduled health probe → 10-minute `staticData` error fingerprint deduplication → severity routing (`CRITICAL` vs `WARNING`) to Slack, Feishu, Email & Dead-Letter log.

---

## Also Built by Us
- **[TableForge Local Pro ($14.90 Lifetime)](https://zhuyeqing3.gumroad.com/l/tableforge-local-pro)** — Zero-subscription Chrome/Edge/Firefox web table & list extractor with UTF-8 BOM CSV, Obsidian Markdown, and direct n8n Webhook push ([Live Demo](https://yeqing-1971.github.io/tableforge-local/)).
- All products: **[zhuyeqing3.gumroad.com](https://zhuyeqing3.gumroad.com/)**
