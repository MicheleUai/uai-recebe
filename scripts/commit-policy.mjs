import { execFileSync } from 'node:child_process';

// Ancestors of this pre-policy baseline are grandfathered, never by date.
export const BASELINE = '171dfb40146670c86da250c59ecef85f0244ffdb';
export const LIMIT = 200;
export function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}
export function sha(value) {
  if (!/^[a-f0-9]{40}$/.test(value)) throw new Error('Invalid commit SHA');
  return value;
}
export function newCommits(base, head, cwd, baseline = BASELINE) {
  return git(
    [
      'rev-list',
      '--reverse',
      '--no-merges',
      sha(head),
      `^${sha(base)}`,
      `^${sha(baseline)}`,
    ],
    cwd,
  )
    .trim()
    .split('\n')
    .filter(Boolean);
}
export function measure(commit, cwd) {
  const records = git(
    [
      'diff-tree',
      '--root',
      '--no-commit-id',
      '-r',
      '--no-renames',
      '--no-ext-diff',
      '--no-textconv',
      '--numstat',
      '-z',
      sha(commit),
    ],
    cwd,
  )
    .split('\0')
    .filter(Boolean);
  let additions = 0,
    deletions = 0,
    binaries = 0;
  for (const record of records) {
    const match = /^(\d+|-)\t(\d+|-)\t/.exec(record);
    if (!match) throw new Error('Invalid numstat output');
    if (match[1] === '-' || match[2] === '-') binaries++;
    else {
      additions += Number(match[1]);
      deletions += Number(match[2]);
    }
  }
  return { additions, deletions, binaries, total: additions + deletions };
}
export function needsException(stats) {
  return stats.total > LIMIT || stats.binaries > 0;
}
export function approvalCandidates(reviews, head, commit, identities) {
  // Unmapped authors cannot be proven independent: fail closed.
  if (identities.some((login) => !login)) return [];
  const excluded = new Set(identities.map((login) => login.toLowerCase()));
  const latest = new Map();
  for (const review of [...reviews].sort((a, b) => a.id - b.id)) {
    if (review.state !== 'PENDING')
      latest.set(review.user.login.toLowerCase(), review);
  }
  return [...latest.values()].filter(
    (review) =>
      review.state === 'APPROVED' &&
      review.commit_id === head &&
      review.user.type === 'User' &&
      !excluded.has(review.user.login.toLowerCase()) &&
      (review.body ?? '')
        .split(/\r?\n/)
        .some((line) =>
          new RegExp(`^Commit-Policy-Exception: ${sha(commit)} \\S.*$`).test(
            line,
          ),
        ),
  );
}
export function canApprove(permission) {
  return ['write', 'maintain', 'admin'].includes(permission);
}
