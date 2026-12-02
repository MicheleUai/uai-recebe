import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Buffer } from 'node:buffer';
import { git, measure, newCommits, needsException } from './commit-policy.mjs';

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'uai-policy-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (...args) => git(args, cwd).trim();
  run('init', '--quiet');
  run('config', 'user.name', 'Policy Test');
  run('config', 'user.email', 'policy@example.invalid');
  run('config', 'core.autocrlf', 'false');
  const write = (name, text) => writeFileSync(join(cwd, name), text);
  const commit = () => {
    run('add', '--all');
    run('commit', '--quiet', '-m', 'test: fixture');
    return run('rev-parse', 'HEAD');
  };
  return { cwd, run, write, commit };
}
const lines = (count) => 'line\n'.repeat(count);

test('old oversized history is excluded by ancestry; timestamps do not matter', (t) => {
  const r = repository(t);
  r.write('old.txt', lines(500));
  const baseline = r.commit();
  r.write('new.txt', lines(200));
  const first = r.commit();
  r.write('next.txt', 'next\n');
  const second = r.commit();
  assert.deepEqual(newCommits(baseline, second, r.cwd, baseline), [
    first,
    second,
  ]);
  assert.deepEqual(newCommits(first, second, r.cwd, baseline), [second]);
  assert.equal(needsException(measure(first, r.cwd)), false);
});
test('each commit is checked, even when a later commit reverses the change', (t) => {
  const r = repository(t);
  r.write('base', 'base\n');
  const base = r.commit();
  r.write('large', lines(201));
  const add = r.commit();
  rmSync(join(r.cwd, 'large'));
  const remove = r.commit();
  assert.deepEqual(newCommits(base, remove, r.cwd, base), [add, remove]);
  assert.deepEqual(measure(remove, r.cwd), {
    additions: 0,
    deletions: 201,
    binaries: 0,
    total: 201,
  });
  assert.equal(needsException(measure(add, r.cwd)), true);
  assert.equal(needsException(measure(remove, r.cwd)), true);
});
test('merge commits are ignored but their non-merge ancestors remain checked', (t) => {
  const r = repository(t);
  r.write('base', 'base\n');
  const base = r.commit();
  r.write('change', 'new\n');
  const change = r.commit();
  const merge = r.run(
    'commit-tree',
    'HEAD^{tree}',
    '-p',
    change,
    '-p',
    base,
    '-m',
    'merge fixture',
  );
  assert.deepEqual(newCommits(base, merge, r.cwd, base), [change]);
});
test('generated lockfiles count fully and renames count deletion plus addition', (t) => {
  const r = repository(t);
  r.write('package-lock.json', lines(101));
  const root = r.commit();
  assert.equal(measure(root, r.cwd).total, 101);
  renameSync(join(r.cwd, 'package-lock.json'), join(r.cwd, 'renamed.lock'));
  assert.equal(measure(r.commit(), r.cwd).total, 202);
});
test('binary changes need approval even with zero text lines', (t) => {
  const r = repository(t);
  r.write('asset.bin', Buffer.from([0, 1, 2, 3]));
  const stats = measure(r.commit(), r.cwd);
  assert.deepEqual(stats, {
    additions: 0,
    deletions: 0,
    binaries: 1,
    total: 0,
  });
  assert.equal(needsException(stats), true);
});
test('spaces in filenames do not corrupt numstat parsing', (t) => {
  const r = repository(t);
  r.write('file with spaces.txt', 'one\ntwo\n');
  assert.equal(measure(r.commit(), r.cwd).total, 2);
});
test('unknown revisions fail closed', (t) => {
  const r = repository(t);
  assert.throws(() =>
    newCommits('a'.repeat(40), 'b'.repeat(40), r.cwd, 'c'.repeat(40)),
  );
});
