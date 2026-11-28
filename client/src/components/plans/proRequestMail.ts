import type { PlanName } from '../../types/user'

/** The email a Pro request opens with: subject and body already written. Pure. */
export function proRequestMail(o: { login: string; plan: PlanName | null; needs: string[]; about: string }): { subject: string; body: string } {
  const who = o.login.trim().replace(/^@/, '')
  const lines = [
    'Hi,',
    '',
    "I'd like to request OpenXP Pro.",
    '',
    `GitHub: ${who ? `@${who} (https://github.com/${who})` : '(not given)'}`,
    `Current plan: ${o.plan ? o.plan[0].toUpperCase() + o.plan.slice(1) : 'not signed in yet'}`,
  ]
  if (o.needs.length) lines.push('', "What I'd use Pro for:", ...o.needs.map((n) => `- ${n}`))
  if (o.about.trim()) lines.push('', 'About me:', o.about.trim())
  lines.push('', 'Thanks!')
  return { subject: `OpenXP Pro request${who ? `: @${who}` : ''}`, body: lines.join('\n') }
}
