#!/usr/bin/env node
/**
 * n8n Production Workflow Linter & Static Validator (Zero Dependencies)
 * Usage: node validate-n8n.mjs <workflow.json> [more-workflows.json ...]
 *
 * Catches silent production failures BEFORE you import into n8n:
 *  1. Invalid JSON / missing required workflow fields (nodes, connections, settings)
 *  2. Duplicate node IDs, duplicate node names, and malformed UUID identifiers
 *  3. Broken/dangling connection references & unreachable orphan nodes
 *  4. JavaScript syntax errors inside n8n Code nodes (via node:vm)
 *  5. External I/O nodes (HTTP Request, Email, LLM/CRM calls) missing retryOnFail backoff
 *  6. Missing global settings.errorWorkflow linkage (silent failure risk)
 *  7. Accidental hardcoded API keys/tokens (OpenAI, Anthropic, Slack, Bearer, GitHub)
 *
 * MIT License — https://github.com/yeqing-1971/n8n-production-ai-workflows
 * Need 3 pre-validated 53-node production AI workflows? -> https://zhuyeqing3.gumroad.com/l/n8n-production-ai-suite
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const IO_NODE_PATTERNS = [
  /httpRequest/i, /emailSend/i, /slack/i, /hubspot/i, /notion/i, /airtable/i,
  /openAi/i, /anthropic/i, /googleGemini/i, /postgres/i, /mysql/i, /webhook/i,
];

const SECRET_PATTERNS = [
  { name: 'OpenAI/Anthropic Key', re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Slack Token', re: /\bxox[baprs]-[A-Za-z0-9-]{15,}\b/ },
  { name: 'GitHub PAT', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: 'Hardcoded Bearer Token', re: /Bearer\s+[A-Za-z0-9._-]{24,}/ },
];

function isTriggerNode(node) {
  const t = String(node.type || '');
  if (/respondToWebhook/i.test(t)) return false;
  return /trigger$/i.test(t) || /\.webhook$/i.test(t) || /\.(cron|schedule|interval|start)$/i.test(t);
}

function isStickyOrNoOp(node) {
  return /stickyNote/i.test(String(node.type || ''));
}

function isExternalIoNode(node) {
  const t = String(node.type || '');
  if (isTriggerNode(node) || isStickyOrNoOp(node) || /respondToWebhook/i.test(t)) return false;
  return IO_NODE_PATTERNS.some((re) => re.test(t));
}

function lintWorkflow(filePath) {
  const errors = [];
  const warnings = [];
  const raw = fs.readFileSync(filePath, 'utf8');

  let wf;
  try {
    wf = JSON.parse(raw);
  } catch (err) {
    return { filePath, errors: [`Invalid JSON syntax: ${err.message}`], warnings, stats: null };
  }

  if (!Array.isArray(wf.nodes) || wf.nodes.length === 0) {
    errors.push('Missing or empty top-level `nodes` array.');
    return { filePath, errors, warnings, stats: null };
  }
  if (!wf.connections || typeof wf.connections !== 'object') {
    errors.push('Missing or invalid top-level `connections` object.');
  }

  if (wf.id && !UUID_RE.test(String(wf.id))) {
    warnings.push(`Top-level workflow id "${wf.id}" is not a standard UUID.`);
  }
  if (wf.settings?.executionOrder !== 'v1') {
    warnings.push('`settings.executionOrder` is not set to "v1" (recommended for deterministic n8n execution).');
  }

  const hasErrorTrigger = wf.nodes.some((n) => /errorTrigger/i.test(String(n.type || '')));
  if (!hasErrorTrigger && !wf.settings?.errorWorkflow) {
    warnings.push('Missing `settings.errorWorkflow` — failures will fail silently unless routed to an Error Watchdog workflow.');
  }

  const seenIds = new Set();
  const seenNames = new Set();
  const nodeByName = new Map();
  let codeNodes = 0, ioNodes = 0, ioNodesWithRetry = 0;

  for (const node of wf.nodes) {
    if (!node || typeof node !== 'object') {
      errors.push('Encountered non-object entry in `nodes`.');
      continue;
    }
    if (!node.name) {
      errors.push(`Node with id "${node.id || '(none)'}" is missing a name.`);
    } else if (seenNames.has(node.name)) {
      errors.push(`Duplicate node name: "${node.name}" (breaks connection routing).`);
    } else {
      seenNames.add(node.name);
      nodeByName.set(node.name, node);
    }

    if (!node.id) {
      warnings.push(`Node "${node.name}" has no id.`);
    } else if (seenIds.has(node.id)) {
      errors.push(`Duplicate node id "${node.id}" on node "${node.name}".`);
    } else {
      seenIds.add(node.id);
    }

    if (!Array.isArray(node.position) || node.position.length !== 2) {
      warnings.push(`Node "${node.name}" has invalid canvas position.`);
    }

    if (/\.code$/i.test(String(node.type || '')) || /function/i.test(String(node.type || ''))) {
      const code = node.parameters?.jsCode || node.parameters?.functionCode;
      if (typeof code === 'string' && code.trim().length > 0) {
        codeNodes++;
        try {
          new vm.Script(`async function __n8nCodeNode__() {\n${code}\n}`);
        } catch (err) {
          errors.push(`JS syntax error in Code node "${node.name}": ${err.message}`);
        }
      }
    }

    if (isExternalIoNode(node)) {
      ioNodes++;
      if (node.retryOnFail === true) {
        ioNodesWithRetry++;
      } else {
        warnings.push(`External I/O node "${node.name}" (${node.type}) lacks \`retryOnFail: true\`.`);
      }
    }

    const serialized = JSON.stringify(node.parameters || {});
    for (const pat of SECRET_PATTERNS) {
      const match = serialized.match(pat.re);
      if (match && !serialized.includes('$env.')) {
        errors.push(`Potential hardcoded ${pat.name} detected in node "${node.name}". Use \`={{ $env.YOUR_VAR }}\` or n8n Credentials instead.`);
      }
    }
  }

  const adj = new Map();
  let edgeCount = 0;
  for (const [srcName, branches] of Object.entries(wf.connections || {})) {
    if (!nodeByName.has(srcName)) {
      errors.push(`Connection references unknown source node: "${srcName}".`);
      continue;
    }
    const main = branches?.main;
    if (!Array.isArray(main)) continue;
    for (const branch of main) {
      if (!Array.isArray(branch)) continue;
      for (const edge of branch) {
        if (!edge?.node || !nodeByName.has(edge.node)) {
          errors.push(`Broken connection from "${srcName}" -> unknown target "${edge?.node}".`);
        } else {
          edgeCount++;
          if (!adj.has(srcName)) adj.set(srcName, []);
          adj.get(srcName).push(edge.node);
        }
      }
    }
  }

  const triggers = wf.nodes.filter((n) => isTriggerNode(n)).map((n) => n.name);
  if (triggers.length === 0) {
    warnings.push('No trigger node detected in workflow.');
  } else {
    const visited = new Set(triggers);
    const queue = [...triggers];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    for (const node of wf.nodes) {
      if (!isStickyOrNoOp(node) && !visited.has(node.name)) {
        warnings.push(`Unreachable orphan node: "${node.name}" (${node.type}).`);
      }
    }
  }

  return {
    filePath, errors, warnings,
    stats: {
      name: wf.name || path.basename(filePath),
      totalNodes: wf.nodes.length,
      triggers: triggers.length,
      edges: edgeCount,
      codeNodes,
      ioNodes,
      ioNodesWithRetry,
      hasErrorWorkflow: hasErrorTrigger || Boolean(wf.settings?.errorWorkflow),
    },
  };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.log('Usage: node validate-n8n.mjs <workflow.json> [more-workflows.json ...]');
    process.exit(args.length === 0 ? 1 : 0);
  }

  let totalErrors = 0, totalWarnings = 0;
  for (const target of args) {
    const abs = path.resolve(target);
    if (!fs.existsSync(abs)) {
      console.error(`[ERROR] File not found: ${target}`);
      totalErrors++;
      continue;
    }
    const res = lintWorkflow(abs);
    totalErrors += res.errors.length;
    totalWarnings += res.warnings.length;

    const badge = res.errors.length === 0 ? 'PASS' : 'FAIL';
    console.log(`\n[${badge}] ${path.basename(target)}${res.stats ? ` — ${res.stats.name}` : ''}`);
    if (res.stats) {
      console.log(
        `  Nodes: ${res.stats.totalNodes} | Triggers: ${res.stats.triggers} | Edges: ${res.stats.edges} | ` +
          `Code Nodes: ${res.stats.codeNodes} | I/O Retries: ${res.stats.ioNodesWithRetry}/${res.stats.ioNodes} | ` +
          `Error Handler: ${res.stats.hasErrorWorkflow ? 'YES' : 'NO'}`
      );
    }
    for (const e of res.errors) console.error(`  [ERROR] ${e}`);
    for (const w of res.warnings) console.warn(`  [WARN]  ${w}`);
  }

  console.log(`\nSummary: ${totalErrors} error(s), ${totalWarnings} warning(s).`);
  process.exit(totalErrors > 0 ? 1 : 0);
}

main();
