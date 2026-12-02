import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { measure, newCommits, sha } from './commit-policy.mjs';
import { evaluate } from './commit-policy-github.mjs';

const {
  GITHUB_TOKEN,
  GITHUB_REPOSITORY: repository,
  GITHUB_EVENT_PATH,
} = process.env;
if (!GITHUB_TOKEN || !/^[\w.-]+\/[\w.-]+$/.test(repository ?? ''))
  throw new Error('Missing GitHub context');
const event = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'));
const number = event.pull_request?.number ?? Number(event.inputs?.pull_request);
if (!Number.isSafeInteger(number) || number < 1)
  throw new Error('Invalid PR number');
async function request(endpoint, body) {
  const response = await globalThis.fetch(`https://api.github.com${endpoint}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
  return response.json();
}
const endpoint = `/repos/${repository}`;
const pull = await request(`${endpoint}/pulls/${number}`);
const head = sha(pull.head.sha);
const base = sha(pull.base.sha);
if (pull.state !== 'open' || pull.base.repo.full_name !== repository)
  throw new Error('Invalid PR');
if (event.pull_request && event.pull_request.head.sha !== head)
  throw new Error('Stale event: rerun the latest workflow');
const status = (state, description) =>
  request(`${endpoint}/statuses/${head}`, {
    state,
    description,
    context: 'Commit policy',
    target_url: `https://github.com/${repository}/actions/runs/${process.env.GITHUB_RUN_ID}`,
  });
await status('pending', 'Checking each new non-merge commit');
try {
  // Fetch objects only. Never checkout, install or execute any PR content.
  const authorization = Buffer.from(`x-access-token:${GITHUB_TOKEN}`).toString(
    'base64',
  );
  execFileSync(
    'git',
    ['fetch', '--no-tags', `https://github.com/${repository}.git`, base, head],
    {
      stdio: 'pipe',
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
        GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${authorization}`,
      },
    },
  );
  const results = await evaluate({
    request,
    repository,
    number,
    pull,
    commits: newCommits(base, head),
    measure,
  });
  for (const row of results) process.stdout.write(`${JSON.stringify(row)}\n`);
  const current = await request(`${endpoint}/pulls/${number}`);
  if (current.head.sha !== head || current.base.sha !== base)
    throw new Error('PR changed during validation');
  const passed = results.every((row) => row.passed);
  await status(
    passed ? 'success' : 'failure',
    passed
      ? 'All commits comply'
      : 'Oversized or binary commit without independent approval',
  );
  if (!passed) process.exitCode = 1;
} catch {
  await status(
    'failure',
    'Validation failed closed; check API access and repository history',
  );
  throw new Error('Commit policy validation failed; no exception granted');
}
