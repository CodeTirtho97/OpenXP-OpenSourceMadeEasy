import type { DocsLink, Resources } from '../types/resources'
import { apiFetch } from './client'

/** The Wiki: learning resources, programs and message templates. */
export const fetchResources = () => apiFetch<Resources>('/api/resources')

/** Useful doc links for one repo (contributing guide, setup, code of conduct…). */
export const fetchRepoDocs = (repoId: string) => apiFetch<{ repo: string; links: DocsLink[] }>(`/api/repos/${repoId}/docs`)

/** Fills {placeholders} that we know; the rest stay for the user to edit. */
export function fillTemplate(text: string, values: Record<string, string | number | undefined>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (values[key] !== undefined ? String(values[key]) : match))
}
