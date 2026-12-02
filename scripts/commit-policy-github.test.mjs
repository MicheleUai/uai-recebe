import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, paginate } from './commit-policy-github.mjs';

const head = 'a'.repeat(40);
const commit = 'b'.repeat(40);
const pull = { head: { sha: head }, user: { login: 'author' } };
const approved = {
  id: 1,
  state: 'APPROVED',
  commit_id: head,
  user: { login: 'reviewer', type: 'User' },
  body: `Commit-Policy-Exception: ${commit} documented reason`,
};
const stats = { additions: 101, deletions: 100, total: 201, binaries: 0 };
function fixture({
  reviews = [approved],
  permission = 'write',
  author = 'writer',
} = {}) {
  const calls = [];
  const request = async (url) => {
    calls.push(url);
    if (url.includes('/reviews?')) return reviews;
    if (url.includes('/commits/'))
      return {
        author: author && { login: author },
        committer: { login: 'committer' },
      };
    if (url.endsWith('/permission')) return { permission };
    throw new Error(`Unexpected request: ${url}`);
  };
  return { request, calls };
}
const run = (request, measure = () => stats) =>
  evaluate({
    request,
    repository: 'owner/repo',
    number: 1,
    pull,
    commits: [commit],
    measure,
  });
test('independent writer explicitly approves oversized commit', async () => {
  const { request, calls } = fixture();
  const [result] = await run(request);
  assert.equal(result.passed, true);
  assert.equal(result.approved, true);
  assert.equal(calls.length, 3);
});
test('oversized and binary commits fail without an approved review', async () => {
  const { request } = fixture({ reviews: [] });
  assert.equal((await run(request))[0].passed, false);
  assert.equal(
    (await run(request, () => ({ ...stats, total: 0, binaries: 1 })))[0].passed,
    false,
  );
});
test('read-only and triage users cannot authorize exceptions', async () => {
  for (const permission of ['read', 'triage', 'none']) {
    assert.equal((await run(fixture({ permission }).request))[0].passed, false);
  }
});
test('self approval and unknown commit identity never query reviewer permissions', async () => {
  for (const author of ['reviewer', null]) {
    const { request, calls } = fixture({ author });
    assert.equal((await run(request))[0].passed, false);
    assert.equal(
      calls.some((url) => url.endsWith('/permission')),
      false,
    );
  }
});
test('API failure cannot grant approval', async () => {
  await assert.rejects(
    run(async () => {
      throw new Error('API unavailable');
    }),
    /API unavailable/,
  );
});
test('compliant commits do not need reviews or API privileges', async () => {
  const result = await run(
    async () => {
      throw new Error('Must not call API');
    },
    () => ({ ...stats, total: 200 }),
  );
  assert.equal(result[0].passed, true);
  assert.equal(result[0].approved, false);
});
test('all review pages are read; malformed API response fails closed', async () => {
  const pages = [];
  const result = await paginate(async (url) => {
    pages.push(url);
    return pages.length === 1 ? Array(100).fill(approved) : [approved];
  }, '/reviews');
  assert.equal(result.length, 101);
  assert.equal(pages[1], '/reviews?per_page=100&page=2');
  await assert.rejects(
    paginate(async () => ({}), '/reviews'),
    /Invalid paginated/,
  );
});
