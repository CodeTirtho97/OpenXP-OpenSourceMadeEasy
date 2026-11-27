import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchRepoDocs, fetchResources, fillTemplate } from '../api/resources'
import CopyButton from './CopyButton'

const KIND_LABEL = { contributing: 'Start here', readme: 'Project', docsFolder: 'Project', language: 'Language', tech: 'Tech used' } as const

/** Side drawer: what to read before contributing to a repo, plus ready-to-copy messages (plan §11.6). */
export default function DocsPanel({ repoId, repoFullName, issueNumber, onClose }: { repoId: string; repoFullName: string; issueNumber: number; onClose: () => void }) {
  const docs = useQuery({ queryKey: ['repo-docs', repoId], queryFn: () => fetchRepoDocs(repoId), staleTime: 10 * 60_000 })
  const resources = useQuery({ queryKey: ['resources'], queryFn: fetchResources, staleTime: Infinity })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const templates = (resources.data?.templates ?? []).filter((t) => t.id === 'ask-to-work' || t.id === 'pr-description')

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="docs-title">
      <button type="button" aria-label="Close the docs panel" tabIndex={-1} className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside className="relative h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="docs-title" className="text-lg font-bold">
              Before you start
            </h2>
            <p className="text-sm text-slate-500">{repoFullName}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
            Close
          </button>
        </div>

        <h3 className="mt-4 text-sm font-semibold">Read these</h3>
        {docs.isPending && <p className="mt-2 text-sm text-slate-500">Loading…</p>}
        {docs.isError && (
          <p role="alert" className="mt-2 text-sm text-rose-600">
            Couldn't load the docs links.
          </p>
        )}
        {docs.data && (
          <ol className="mt-2 space-y-2">
            {docs.data.links.map((l) => (
              <li key={l.url} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                <span className="text-xs uppercase tracking-wide text-slate-500">{KIND_LABEL[l.kind]}</span>
                <a href={l.url} target="_blank" rel="noreferrer" className="block font-semibold hover:underline">
                  {l.title} ↗
                </a>
                {l.extra && (
                  <span className="mt-1 flex flex-wrap gap-2 text-xs">
                    {l.extra.map((e) => (
                      <a key={e.url} href={e.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline dark:text-indigo-400">
                        {e.title}
                      </a>
                    ))}
                  </span>
                )}
                {l.note && <p className="mt-1 text-xs text-slate-500">{l.note}</p>}
              </li>
            ))}
          </ol>
        )}

        {templates.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-semibold">Ready-to-copy messages</h3>
            <p className="text-xs text-slate-500">OpenXP never posts for you: copy, edit the {'{parts}'}, and paste on GitHub.</p>
            <ul className="mt-2 space-y-3">
              {templates.map((t) => {
                const text = fillTemplate(t.text, { issue: issueNumber })
                return (
                  <li key={t.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-950">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{t.title}</span>
                      <CopyButton text={text} />
                    </div>
                    <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300">{text}</pre>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </aside>
    </div>
  )
}
