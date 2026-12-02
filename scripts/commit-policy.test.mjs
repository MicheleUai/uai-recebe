import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalCandidates,
  canApprove,
  needsException,
  sha,
} from './commit-policy.mjs';

const head = 'a'.repeat(40);
const commit = 'b'.repeat(40);
const identities = ['author', 'writer', 'committer'];
const review = {
  id: 1,
  state: 'APPROVED',
  commit_id: head,
  user: { login: 'maintainer', type: 'User' },
  body: `Commit-Policy-Exception: ${commit} necessary generated update`,
};
const candidates = (reviews, owners = identities) =>
  approvalCandidates(reviews, head, commit, owners);

test('200 lines are allowed; 201 or a binary require approval', () => {
  for (const total of [0, 49, 50, 150, 200]) {
    assert.equal(needsException({ total, binaries: 0 }), false);
  }
  assert.equal(needsException({ total: 201, binaries: 0 }), true);
  assert.equal(needsException({ total: 0, binaries: 1 }), true);
});
test('only full lowercase SHAs are accepted', () => {
  assert.equal(sha(head), head);
  for (const value of ['HEAD', '--all', 'a'.repeat(39), '../file']) {
    assert.throws(() => sha(value));
  }
});
test('explicit approval of exact commit and current head', () => {
  assert.deepEqual(candidates([review]), [review]);
  for (const patch of [
    { state: 'COMMENTED' },
    { state: 'DISMISSED' },
    { commit_id: commit },
    { body: `Commit-Policy-Exception: ${commit}` },
    { body: `Commit-Policy-Exception: ${head} reason` },
    { body: 'Looks good' },
    { user: { login: 'bot', type: 'Bot' } },
  ])
    assert.deepEqual(candidates([{ ...review, ...patch }]), []);
});
test('PR author, commit author and committer cannot approve themselves', () => {
  for (const login of identities) {
    assert.deepEqual(
      candidates([
        { ...review, user: { login: login.toUpperCase(), type: 'User' } },
      ]),
      [],
    );
  }
  assert.deepEqual(candidates([review], ['author', null, 'committer']), []);
});
test('latest submitted review supersedes approval, regardless of API order', () => {
  const revoked = { ...review, id: 2, state: 'CHANGES_REQUESTED' };
  assert.deepEqual(candidates([revoked, review]), []);
  assert.deepEqual(candidates([review, { ...revoked, state: 'PENDING' }]), [
    review,
  ]);
});
test('only repository writers, maintainers and admins can approve', () => {
  for (const role of ['write', 'maintain', 'admin'])
    assert.equal(canApprove(role), true);
  for (const role of ['read', 'triage', 'none', undefined])
    assert.equal(canApprove(role), false);
});
