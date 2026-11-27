/**
 * Checks every external URL in the config files (plan §12.4). Not part of `npm test` or CI:
 * the internet is flaky, and a dead link should be fixed by a human.
 *
 *   npm run check-links
 */
import { learningResources, programs, starterRepos, techDocs } from '../src/config/index.js';

const urls = new Map<string, string>(); // url → where it's used
for (const [key, d] of Object.entries(techDocs)) {
  urls.set(d.docs, `tech-docs.json: ${key}`);
  if (d.reference) urls.set(d.reference, `tech-docs.json: ${key} (reference)`);
  for (const t of d.testing ?? []) urls.set(t, `tech-docs.json: ${key} (testing)`);
}
for (const r of learningResources) urls.set(r.url, `learning-resources.json: ${r.title}`);
for (const p of programs) urls.set(p.url, `programs.json: ${p.name}`);
for (const s of starterRepos) urls.set(`https://github.com/${s.fullName}`, `starter-repos.json: ${s.fullName}`);

async function check(url: string): Promise<{ ok: boolean; status: string }> {
  const attempt = async (method: 'HEAD' | 'GET') => {
    const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'User-Agent': 'OpenXP link checker' } });
    return res.status;
  };
  try {
    let status = await attempt('HEAD');
    if (status === 405 || status === 403 || status === 404) status = await attempt('GET'); // some sites refuse HEAD
    return { ok: status >= 200 && status < 400, status: String(status) };
  } catch (err) {
    return { ok: false, status: (err as Error).name === 'TimeoutError' ? 'timeout' : (err as Error).message };
  }
}

const entries = [...urls];
const failures: string[] = [];
let next = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (next < entries.length) {
      const [url, where] = entries[next++];
      const r = await check(url);
      if (!r.ok) failures.push(`  ${r.status.padEnd(8)} ${url}  (${where})`);
    }
  }),
);

console.log(`Checked ${entries.length} links: ${entries.length - failures.length} OK, ${failures.length} failed.`);
if (failures.length) {
  console.log(failures.sort().join('\n'));
  process.exitCode = 1;
}
