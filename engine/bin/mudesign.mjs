#!/usr/bin/env node
// mudesign engine CLI. Every command prints readable text by default and a single
// JSON document with --json (skills use --json so they can parse the result).

import fs from 'node:fs';

const HELP = `mudesign engine

Usage: node engine/bin/mudesign.mjs <command> [options] [--json]

Environment and setup
  doctor                                  what is installed, index status, problems
  setup plan|deps|model|browser|verify    heavy installs (run plan first, ask the user)
      deps: --deps-dir <dir>   model: --model embeddinggemma|qwen3
  config get | config set model <key>

Knowledge library
  search "<query>" [--type t] [--tags a,b] [--scope bundled,global,project] [--k 8] [--keyword-only]
  consult "<what you are about to design>" [--n 3] [--scope s]
                                          best references, book and principle passages, and examples,
                                          ranked separately; run before planning a page or component
  index build [--scope s] [--force] [--write-bundled]
  ingest md|pdf|epub <file> [--title] [--topics a,b]     --scope global|project (default global)
  ingest url <url> [--title] [--topics a,b]
  ingest example <dir> | --code <file> --meta <meta.json> [--screenshot <png>] [--id <id>]
  ingest site <url> [--title] [--click <selector>]         scroll frames + computed style facts
  ingest image <file | folder> [--title] [--element hero] [--topics a,b] [--notes <file.md>]
                                                           a picture of a UI you like, described in a note
  library list [--scope s] [--type t]
  library remove <id> --scope global|project
  library validate [--scope s]

Design tokens and visual checks
  tokens validate <tokens.json>
  tokens build <tokens.json> [--out <dir>] [--inline <html>]
                                          writes tokens.css, tokens.theme.css, tokens.data.json;
                                          --inline fills the markers in a standalone HTML page
  contrast <tokens.json> [--mode light|dark|all]           WCAG AA over semantic pairs
  shot <url|file|dir> [--viewports mobile,tablet,desktop] [--out <dir>] [--name n] [--path /p] [--full]

Common options
  --project <dir>   project folder for the project scope (default: current directory)
  --json            machine-readable output
`;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      args._.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const key = (eq > 0 ? a.slice(2, eq) : a.slice(2)).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (eq > 0) args[key] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) args[key] = argv[++i];
      else args[key] = true;
    } else args._.push(a);
  }
  return args;
}

function out(args, data, text) {
  if (args.json) process.stdout.write(JSON.stringify(data, null, 2) + '\n');
  else process.stdout.write((typeof text === 'function' ? text(data) : text ?? JSON.stringify(data, null, 2)) + '\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [cmd, sub, ...rest] = args._;
  if (!cmd || cmd === 'help' || args.help) return out(args, { help: HELP }, HELP);

  switch (cmd) {
    case 'doctor': {
      const { doctor, formatDoctor } = await import('../src/doctor.mjs');
      const r = await doctor(args);
      return out(args, r, formatDoctor);
    }

    case 'setup': {
      const s = await import('../src/setup.mjs');
      const fn = { plan: s.setupPlan, deps: s.setupDeps, model: s.setupModel, browser: s.setupBrowser, verify: s.setupVerify }[sub];
      if (!fn) throw new Error('setup needs one of: plan, deps, model, browser, verify');
      if (args.json) args.quiet = true;
      const r = await fn(args);
      return out(args, r, (d) =>
        sub === 'plan'
          ? [
              'mudesign setup plan',
              ...d.items.map((i) => `  ${i.needed ? 'NEEDED ' : 'done   '} ${i.step.padEnd(8)} ~${i.approxMB} MB  ${i.label}`),
              `  total to download: ~${d.totalNeededMB} MB`,
            ].join('\n')
          : JSON.stringify(d, null, 2)
      );
    }

    case 'config': {
      const { readConfig, writeConfig } = await import('../src/config.mjs');
      if (sub === 'set') {
        const [key, value] = rest;
        if (key !== 'model') throw new Error('Only "model" can be set (embeddinggemma or qwen3).');
        const { MODELS } = await import('../src/embed.mjs');
        if (!MODELS[value]) throw new Error(`Unknown model "${value}". Choose: ${Object.keys(MODELS).join(', ')}`);
        return out(args, writeConfig({ model: value }));
      }
      return out(args, readConfig());
    }

    case 'search': {
      const { search } = await import('../src/search.mjs');
      const query = [sub, ...rest].filter(Boolean).join(' ');
      const r = await search(query, args);
      return out(args, r, (d) => {
        const lines = [`${d.results.length} result(s) for "${d.query}" — ${d.mode} search${d.mode === 'keyword' ? ' (no embedding model; install it with /mudesign:setup for meaning-based search)' : ''}`];
        d.results.forEach((x, i) => {
          lines.push(`${i + 1}. [${x.scope}/${x.kind || x.type}] ${x.title}${x.heading ? ' > ' + x.heading : ''}  (${x.score})`);
          lines.push(`   ${x.path}`);
          lines.push(`   ${x.snippet}`);
        });
        for (const w of d.warnings) lines.push(`warning: ${w}`);
        return lines.join('\n');
      });
    }

    case 'consult': {
      const { consult } = await import('../src/search.mjs');
      const r = await consult([sub, ...rest].filter(Boolean).join(' '), args);
      return out(args, r, (d) => {
        const lines = [`Library on "${d.query}" — ${d.mode} search`];
        for (const [name, items] of Object.entries(d.groups)) {
          lines.push('', `${name.toUpperCase()} (${items.length})`);
          items.forEach((x, i) => {
            lines.push(`${i + 1}. [${x.scope}] ${x.title}${x.heading ? ' > ' + x.heading : ''}`);
            if (x.passage) lines.push(`   ${x.file}`, ...x.passage.split('\n').map((l) => '   | ' + l));
            else lines.push(`   note: ${x.note || x.folder}`, ...x.pictures.map((p) => `   picture: ${p}`), `   ${x.excerpt}`);
          });
        }
        lines.push('', d.next);
        for (const w of d.warnings) lines.push(`warning: ${w}`);
        return lines.join('\n');
      });
    }

    case 'index': {
      if (sub !== 'build') throw new Error('Usage: index build [--scope s] [--force]');
      const { buildIndex } = await import('../src/indexer.mjs');
      const { SCOPES, scopeRoot } = await import('../src/paths.mjs');
      const scopes = args.scope ? String(args.scope).split(',') : SCOPES.filter((s) => fs.existsSync(scopeRoot(s, args)));
      const results = [];
      for (const s of scopes) {
        const r = await buildIndex(s, args);
        delete r.index;
        results.push(r);
      }
      return out(args, { results }, (d) =>
        d.results
          .map((r) => `${r.scope}: ${r.docs} docs, ${r.chunks} chunks, ${r.embedded} embedded, ${r.reused} reused, ${r.mode}${r.changed ? '' : ' (up to date)'}${r.errors.length ? '\n  errors:\n  - ' + r.errors.join('\n  - ') : ''}`)
          .join('\n')
      );
    }

    case 'ingest': {
      const ing = await import('../src/ingest.mjs');
      const r = await ing.ingest(sub, rest, args);
      return out(args, r, (d) => `Added ${d.type} "${d.title}" to the ${d.scope} library:\n  ${d.path}${d.note ? '\n' + d.note : ''}\nIndex: ${d.index.docs} docs, ${d.index.embedded} newly embedded, ${d.index.mode} mode`);
    }

    case 'library': {
      const lib = await import('../src/library-cmd.mjs');
      const r = await lib.libraryCommand(sub, rest, args);
      return out(args, r, lib.formatLibrary(sub));
    }

    case 'tokens': {
      const tk = await import('../src/tokens.mjs');
      const file = rest[0];
      if (!file) throw new Error(`Usage: tokens ${sub || 'build|validate'} <tokens.json>`);
      if (sub === 'validate') {
        const r = tk.validateTokensFile(file);
        out(args, r, (d) => (d.valid ? `valid: ${d.count} tokens` : `INVALID (${d.errors.length} problem(s)):\n- ${d.errors.join('\n- ')}`) + (d.warnings.length ? `\nwarnings:\n- ${d.warnings.join('\n- ')}` : ''));
        if (!r.valid) process.exitCode = 1;
        return;
      }
      if (sub === 'build') {
        const r = tk.buildTokensFile(file, { outDir: args.out, inline: args.inline });
        return out(args, r, (d) => `wrote ${d.files.join(', ')} (${d.count} tokens${d.modes.length ? ', modes: ' + d.modes.join(', ') : ''})`);
      }
      throw new Error('tokens needs build or validate');
    }

    case 'contrast': {
      const { contrastFile } = await import('../src/contrast.mjs');
      const file = sub;
      if (!file) throw new Error('Usage: contrast <tokens.json>');
      const r = contrastFile(file, args);
      out(args, r, (d) =>
        [
          `${d.pass ? 'PASS' : 'FAIL'}: ${d.checks.length} pair(s) checked, ${d.failures.length} failing`,
          ...d.checks.map((c) => `  ${c.pass ? 'ok  ' : 'FAIL'} [${c.mode}] ${c.fg} on ${c.bg}: ${c.ratio}:1 (needs ${c.required}:1, ${c.use})`),
          ...(d.warnings || []).map((w) => `  warning: ${w}`),
        ].join('\n')
      );
      if (!r.pass) process.exitCode = 1;
      return;
    }

    case 'shot': {
      const { shot } = await import('../src/shot.mjs');
      if (!sub) throw new Error('Usage: shot <url|file|dir> [--viewports mobile,tablet,desktop] [--out dir]');
      const r = await shot(sub, args);
      return out(args, r, (d) =>
        [
          ...d.shots.map((s) => `${s.viewport.padEnd(8)} ${s.width}x${s.height}  ${s.file}${s.overflowX ? `  WARNING: horizontal overflow (${s.scrollWidth}px wide)` : ''}`),
          ...(d.consoleErrors.length ? ['console errors:', ...d.consoleErrors.map((e) => '  ' + e)] : []),
          ...(d.failedRequests.length ? ['failed requests:', ...d.failedRequests.map((e) => '  ' + e)] : []),
        ].join('\n')
      );
    }

    default:
      throw new Error(`Unknown command "${cmd}". Run with --help.`);
  }
}

main().catch((err) => {
  const json = process.argv.includes('--json');
  if (json) process.stdout.write(JSON.stringify({ error: err.message, code: err.code || 'ERROR' }, null, 2) + '\n');
  else process.stderr.write(`mudesign: ${err.message}\n`);
  process.exitCode = 1;
});

