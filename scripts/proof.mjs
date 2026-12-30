import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { search } from './mcp.mjs';
import wallet from '../wallet.js';

const rules = [
  { key: 'boundary', skill: 'wallet-boundary', query: 'Bitcoin wallet boundary outside amount' },
  { key: 'change', skill: 'change-traps', query: 'Bitcoin change explorer payment' }
];
const folder = resolve('evidence');
const image = join(folder, 'skills.v5');
const policy = join(folder, 'policy.json');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const pin = json(join(folder, 'pin.json'));
const bin = (pkg, name) => resolve('node_modules', '@knolo', pkg, 'bin', name + '.mjs');
const work = mkdtempSync(join(tmpdir(), 'sats-'));
const local = name => join(work, name);
const options = { cwd: work, env: { ...process.env, HOME: work, USERPROFILE: work } };
function run(binary, ...args) {
  return execFileSync(process.execPath, [binary, ...args], {
    ...options, encoding: 'utf8', timeout: 30000, stdio: 'pipe'
  });
}
const cli = (...args) => run(bin('cli', 'knolo'), ...args);
const box = (cmd, ...args) => run(bin('box', 'knolo-box'), cmd, '--config', local('box.json'), ...args);
const source = rule => join('skills', rule.skill, 'SKILL.md');

function rebuild() {
  // Stage exactly two public sources, never a user's skills or chat history.
  for (const rule of rules) {
    mkdirSync(local(join('skills', rule.skill)), { recursive: true });
    copyFileSync(source(rule), local(source(rule)));
  }
  mkdirSync(local('empty'));
  mkdirSync(local('out'));
  box('init', '--skills', local('skills'), '--managed-skills', local('empty'), '--agent', 'publisher');
  const config = json(local('box.json'));
  for (const scope of ['memory', 'transcripts', 'files']) assert.deepEqual(config.scopes[scope].roots, []);
  box('build');
  const report = JSON.parse(box('export', '--out', local('out'), '--license', 'Apache-2.0'));
  assert.ok(report.ok);
  assert.deepEqual(report.findings, []);
  assert.equal(report.images.length, 1);
  assert.equal(report.images[0].chunks, rules.length);
  assert.equal(report.images[0].stateRoot, pin.stateRoot);
  assert.equal(digest(local('out/skills.v5')), pin.sha256);
  assert.deepEqual(json(local('.knolo/box/policy.json')), json(policy));
  console.log('Box export clean. Rebuilt image matches both pins.');
}

function verify(dir, rule, fresh = false) {
  const file = join(dir, rule.key + '.receipt.json');
  const bundle = json(file);
  const record = bundle.receipt;
  const invoke = cmd => {
    const stdout = cli('receipt', cmd, file, '--pack', image);
    const saved = join(dir, rule.key + '.' + cmd + '.json');
    if (fresh) writeFileSync(saved, stdout, { flag: 'wx' });
    else assert.equal(stdout, read(saved), cmd + ' output differs');
    return JSON.parse(stdout);
  };
  const check = invoke('verify');
  assert.equal(check.ok, true);
  assert.equal(check.integrity, 'record-and-replay');
  assert.equal(check.decision, 'allow');
  assert.equal(check.redactedCaller, true);
  assert.equal(check.receiptId, record.receiptId);
  assert.equal(check.stateRoot, pin.stateRoot);
  assert.equal(check.byteSha256, pin.sha256);
  assert.equal(record.caller, undefined);
  assert.equal(record.query, rule.query);
  assert.equal(record.hitCount, 1);
  assert.equal(record.match, 'all');
  assert.equal(record.returned.length, 1);
  assert.equal(record.returned[0].objectId, record.queryResult.hits[0].objectId);
  assert.deepEqual(bundle.policy, json(policy));
  const cite = invoke('cite');
  assert.equal(cite.bundleSha256, 'sha256-' + digest(file));
  assert.deepEqual(cite.pack, { byteSha256: pin.sha256, stateRoot: pin.stateRoot });
  console.log(rule.key, check.receiptId, 'verified & cited', cite.bundleSha256);
  return record;
}

async function reproduce(dir, stored) {
  const config = local('mcp.json');
  mkdirSync(local('audit'));
  cli('mount', 'add', 'sha256:' + pin.sha256, '--path', image, '--policy', policy,
    '--config', config, '--id', 'skills', '--agent', 'receiver', '--audit-dir', local('audit'));
  const hits = await search(bin('mcp', 'knolo-mcp'), config, options, rules.map(r => r.query));
  for (const [i, rule] of rules.entries()) {
    const hit = hits[i];
    assert.equal(hit.stateRoot, pin.stateRoot);
    assert.ok(hit.excerpt.endsWith(read(source(rule)).trimEnd()), 'Expected entire rule');
    cli('receipt', 'export', hit.receiptId, '--config', config, '--redact',
      '--out', join(dir, rule.key + '.receipt.json'));
    const record = verify(dir, rule, true);
    assert.equal(record.receiptId, hit.receiptId);
    assert.equal(record.returned[0].objectId, hit.objectId);
    assert.equal(record.queryResult.resultRoot, hit.resultRoot);
    if (stored) {
      assert.deepEqual(record.returned, stored[i].returned);
      assert.deepEqual(record.queryResult, stored[i].queryResult);
    }
  }
}

function challenge(record) {
  const fixed = wallet.example('outside', 'inside');
  const wrong = { status: 'exact', fee: 1000, missing: [], pairs: [[99000, 100000]] };
  assert.equal(wallet.accepts(fixed, wrong), false);
  assert.equal(wallet.accepts(fixed, { ...wrong, pairs: [[70000, 71000]] }), true);
  assert.equal(wallet.accepts(wallet.example(), { ...wrong, pairs: [[70000, 71000]] }), false);
  console.log(record.receiptId, 'valid. Outside / inside rejects 99,000 and accepts 70,000.');
  console.log('With both labels unknown, even 70,000 fails as a unique answer.');

  const changed = local('changed.receipt.json');
  const bundle = json(join(folder, 'boundary.receipt.json'));
  bundle.pack.byteSha256 = '0'.repeat(64);
  writeFileSync(changed, JSON.stringify(bundle));
  for (const cmd of ['verify', 'cite']) {
    assert.throws(() => cli('receipt', cmd, changed, '--pack', image),
      err => err.status > 0 && /pack byte digest mismatch/.test(err.stderr)
        && !err.stdout.includes('knolo-verified-answer-v1'));
  }
  console.log('Wrong image pin rejected by verify and cite.');
}

try {
  assert.equal(digest(image), pin.sha256);
  const mode = process.argv[2] ?? 'test';
  assert.ok(['test', 'verify', 'reproduce'].includes(mode));
  if (mode === 'reproduce') {
    mkdirSync('.local', { recursive: true });
    const dir = mkdtempSync(resolve('.local', 'run-'));
    rebuild();
    await reproduce(dir);
    console.log('Fresh receipts and CLI outputs saved in', dir);
  } else {
    const stored = rules.map(rule => verify(folder, rule));
    challenge(stored[0]);
    if (mode === 'test') {
      rebuild();
      await reproduce(work, stored);
      console.log('Both live MCP hits match the saved receipts and source texts.');
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
