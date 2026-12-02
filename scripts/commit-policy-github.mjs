import {
  approvalCandidates,
  canApprove,
  needsException,
} from './commit-policy.mjs';

export async function paginate(request, endpoint) {
  const result = [];
  for (let page = 1; ; page++) {
    const batch = await request(`${endpoint}?per_page=100&page=${page}`);
    if (!Array.isArray(batch))
      throw new Error('Invalid paginated API response');
    result.push(...batch);
    if (batch.length < 100) return result;
  }
}
export async function evaluate({
  request,
  repository,
  number,
  pull,
  commits,
  measure,
}) {
  const endpoint = `/repos/${repository}`;
  let reviews;
  const results = [];
  for (const commit of commits) {
    const stats = measure(commit);
    let approved = false;
    if (needsException(stats)) {
      reviews ??= await paginate(
        request,
        `${endpoint}/pulls/${number}/reviews`,
      );
      const identity = await request(`${endpoint}/commits/${commit}`);
      const candidates = approvalCandidates(reviews, pull.head.sha, commit, [
        pull.user.login,
        identity.author?.login,
        identity.committer?.login,
      ]);
      for (const review of candidates) {
        const access = await request(
          `${endpoint}/collaborators/${encodeURIComponent(review.user.login)}/permission`,
        );
        if (canApprove(access.permission)) {
          approved = true;
          break;
        }
      }
    }
    results.push({
      commit,
      ...stats,
      approved,
      passed: !needsException(stats) || approved,
    });
  }
  return results;
}
