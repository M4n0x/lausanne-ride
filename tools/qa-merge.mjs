#!/usr/bin/env node
// Merge the visual-QA swarm's findings (reports/visual-qa/<wave>/<zone>/findings.json) into one list per owner,
// so each fixer agent gets only its own issues, most visible first.
//
//   node tools/qa-merge.mjs [--dir reports/visual-qa/w9]
//
// Writes <dir>/by-owner.json ({ owner → [finding + zone] }) and <dir>/ALL.md (counts, then per owner: severity, zone,
// what, image, crop). Findings that fail to parse are listed under "_unreadable".
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 || args[i + 1] === undefined ? d : args[i + 1]; };
const dir = opt('dir', 'reports/visual-qa/w9');
const SEV = { high: 0, medium: 1, low: 2 };

const byOwner = {};
const zones = [];
const unreadable = [];
for (const zone of fs.readdirSync(dir).sort()) {
  const f = path.join(dir, zone, 'findings.json');
  if (!fs.existsSync(f)) continue;
  let list;
  try { list = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { unreadable.push(`${f}: ${e.message}`); continue; }
  if (!Array.isArray(list)) list = list.findings ?? [];
  zones.push([zone, list.length]);
  for (const it of list) {
    const owner = String(it.owner_guess || 'other').toLowerCase();
    const rel = (p) => (p ? path.join(dir, zone, p) : null);
    (byOwner[owner] ??= []).push({ zone, ...it, image: rel(it.image), crop: rel(it.crop), examples: (it.examples || []).map((e) => (typeof e === 'string' ? rel(e) : e)) });
  }
}
for (const list of Object.values(byOwner)) list.sort((a, b) => (SEV[a.severity] ?? 3) - (SEV[b.severity] ?? 3) || (b.count ?? 1) - (a.count ?? 1));
if (unreadable.length) byOwner._unreadable = unreadable;
fs.writeFileSync(path.join(dir, 'by-owner.json'), JSON.stringify(byOwner, null, 1));

const owners = Object.keys(byOwner).filter((o) => o !== '_unreadable')
  .sort((a, b) => byOwner[b].filter((x) => x.severity === 'high').length - byOwner[a].filter((x) => x.severity === 'high').length || byOwner[b].length - byOwner[a].length);
const count = (l, s) => l.filter((x) => x.severity === s).length;
let md = `# Visual QA findings (${path.basename(dir)})\n\nZones: ${zones.map(([z, n]) => `${z} (${n})`).join(', ')}\n\n| owner | high | medium | low |\n|---|---|---|---|\n`;
for (const o of owners) md += `| ${o} | ${count(byOwner[o], 'high')} | ${count(byOwner[o], 'medium')} | ${count(byOwner[o], 'low')} |\n`;
for (const o of owners) {
  md += `\n## ${o}\n\n`;
  for (const it of byOwner[o]) {
    md += `- **${it.severity}** [${it.zone}] ${it.what}${it.systemic ? ` _(systemic, ×${it.count ?? '?'})_` : ''} — ${it.street ?? ''} (${it.x}, ${it.z})` +
      `\n  image: ${it.image}${it.crop ? ` · crop: ${it.crop}` : ''}${it.suggested_fix ? `\n  fix: ${it.suggested_fix}` : ''}\n`;
  }
}
if (unreadable.length) md += `\n## unreadable\n\n${unreadable.map((u) => `- ${u}`).join('\n')}\n`;
fs.writeFileSync(path.join(dir, 'ALL.md'), md);
console.log(JSON.stringify({ zones, owners: Object.fromEntries(owners.map((o) => [o, [count(byOwner[o], 'high'), count(byOwner[o], 'medium'), count(byOwner[o], 'low')]])), unreadable: unreadable.length }));
