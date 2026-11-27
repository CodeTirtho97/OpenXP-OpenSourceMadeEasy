import { Link } from 'react-router'

const prose = 'mx-auto max-w-2xl space-y-4 text-slate-700 dark:text-slate-300 [&_h1]:text-3xl [&_h1]:font-extrabold [&_h1]:text-slate-900 dark:[&_h1]:text-slate-100 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 dark:[&_h2]:text-slate-100 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5'
const UPDATED = 'November 2026'

/** Plain-language privacy page (plan §13.7). */
export function Privacy() {
  return (
    <article className={prose}>
      <h1>Privacy</h1>
      <p className="text-sm text-slate-500">Last updated {UPDATED}</p>
      <p>OpenXP helps you find open-source issues and track your contributions. Here is exactly what it keeps and why.</p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Your GitHub identity:</strong> your numeric GitHub id, username and avatar URL, so we know who you are.
        </li>
        <li>
          <strong>Your GitHub access token,</strong> encrypted (AES-256-GCM) and never shown to anyone, so OpenXP can read public GitHub data on your behalf
          (searching issues, checking your pull requests). It only has read access to your public profile.
        </li>
        <li>
          <strong>Your progress:</strong> XP, level, the issues you saved or claimed, your pull requests and their scores, your resume bullets, your settings
          (languages, weekly goal, saved filters), and daily usage counts for plan limits.
        </li>
        <li>
          <strong>Public GitHub data</strong> about repositories and issues (titles, labels, stars, activity), shared by all users as a cache.
        </li>
        <li>
          <strong>A session cookie</strong> that keeps you signed in for up to 30 days. No tracking or advertising cookies.
        </li>
        <li>
          <strong>Server logs</strong> (the page requested, the time it took, your user id). They never include your token.
        </li>
      </ul>

      <h2>What we never do</h2>
      <ul>
        <li>We never write to GitHub for you: no comments, pull requests, stars, assignments or anything else.</li>
        <li>We never sell or share your data, and we never use it for advertising.</li>
        <li>We never read your private repositories.</li>
      </ul>

      <h2>Where the data comes from</h2>
      <p>Everything about repositories, issues and pull requests comes from GitHub's public APIs, read with your token.</p>

      <h2>Delete everything</h2>
      <p>
        In <Link to="/settings">Settings</Link>, "Delete account" permanently removes your account, XP, claims, pull requests, saved filters and usage
        records, signs you out on every device, and revokes OpenXP's access to your GitHub account. You can also revoke access any time in your GitHub
        settings under Applications.
      </p>
    </article>
  )
}

/** Plain-language terms (plan §13.7). */
export function Terms() {
  return (
    <article className={prose}>
      <h1>Terms</h1>
      <p className="text-sm text-slate-500">Last updated {UPDATED}</p>
      <ul>
        <li>OpenXP is a free tool, provided as is. It may have bugs or be unavailable at times.</li>
        <li>XP and levels are a game to help you practise. They are not a certification, and they don't affect anything on GitHub.</li>
        <li>
          Difficulty, health and points are estimates. Always read an issue and the project's contributing guide yourself, and follow each project's rules
          (including any AI policy).
        </li>
        <li>Be kind to maintainers. Don't spam issues with requests, and don't open low-effort pull requests to farm XP.</li>
        <li>Plans and their limits may change. Pro is currently granted by the admin.</li>
        <li>
          You can stop using OpenXP and delete your data at any time (see <Link to="/privacy">Privacy</Link>).
        </li>
      </ul>
    </article>
  )
}
