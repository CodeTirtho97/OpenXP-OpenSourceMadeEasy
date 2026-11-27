import { useQuery } from '@tanstack/react-query'
import { fetchResources } from '../api/resources'
import CopyButton from '../components/CopyButton'

const TAGS: { tag: string; title: string; blurb: string }[] = [
  { tag: 'start-here', title: 'Start here', blurb: 'What open-source contribution is and how it works.' },
  { tag: 'github', title: 'GitHub', blurb: 'Forks, branches and pull requests on GitHub.' },
  { tag: 'git', title: 'Git', blurb: 'The version-control basics you will use every day.' },
  { tag: 'etiquette', title: 'Good habits', blurb: 'Commit messages, versions and licenses.' },
  { tag: 'practice', title: 'Practice', blurb: 'A safe place to make your first pull request.' },
]
const card = 'rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900'

/** The learning hub (plan §12): resources, programs and message templates. Public. */
export default function Learn() {
  const { data, isPending, error } = useQuery({ queryKey: ['resources'], queryFn: fetchResources, staleTime: Infinity })

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Learn</h1>
        <p className="mt-1 max-w-2xl text-slate-600 dark:text-slate-300">Everything you need for your first contributions, the programs worth applying to, and messages you can copy.</p>
      </header>

      {isPending && <p className="text-slate-500">Loading…</p>}
      {error && (
        <p role="alert" className="text-rose-600">
          Couldn't load the learning hub.
        </p>
      )}

      {data && (
        <>
          <section aria-labelledby="resources-title" className="space-y-3">
            <h2 id="resources-title" className="text-xl font-bold">
              Guides
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {TAGS.map(({ tag, title, blurb }) => {
                const items = data.learning.filter((r) => r.tag === tag)
                if (items.length === 0) return null
                return (
                  <section key={tag} aria-labelledby={`tag-${tag}`} className={card}>
                    <h3 id={`tag-${tag}`} className="font-bold">
                      {title}
                    </h3>
                    <p className="text-sm text-slate-500">{blurb}</p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {items.map((r) => (
                        <li key={r.url}>
                          <a href={r.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-400">
                            {r.title} ↗
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          </section>

          <section aria-labelledby="programs-title" className="space-y-3">
            <h2 id="programs-title" className="text-xl font-bold">
              Programs
            </h2>
            <p className="text-sm text-slate-500">Dates change every year. Always check the official site.</p>
            <ul className="grid gap-4 md:grid-cols-3">
              {data.programs.map((p) => (
                <li key={p.name} className={card}>
                  <a href={p.url} target="_blank" rel="noreferrer" className="font-bold hover:underline">
                    {p.name} ↗
                  </a>
                  <dl className="mt-2 space-y-1 text-sm">
                    <div>
                      <dt className="inline font-medium">Who: </dt>
                      <dd className="inline text-slate-600 dark:text-slate-300">{p.who}</dd>
                    </div>
                    <div>
                      <dt className="inline font-medium">When: </dt>
                      <dd className="inline text-slate-600 dark:text-slate-300">{p.window}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{p.notes}</p>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="templates-title" className="space-y-3">
            <h2 id="templates-title" className="text-xl font-bold">
              Message templates
            </h2>
            <p className="text-sm text-slate-500">OpenXP never posts for you. Copy a message, replace the {'{parts}'}, and paste it on GitHub.</p>
            <ul className="space-y-3">
              {data.templates.map((t) => (
                <li key={t.id} className={card}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold">{t.title}</h3>
                    <CopyButton text={t.text} />
                  </div>
                  <p className="text-sm text-slate-500">{t.when}</p>
                  <pre className="mt-2 whitespace-pre-wrap rounded-md bg-slate-50 p-3 font-sans text-sm dark:bg-slate-950">{t.text}</pre>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
