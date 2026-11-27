import { Component, type ReactNode } from 'react'

/** Shows a friendly message instead of a blank page if a page crashes. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-md space-y-3 py-12 text-center">
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="text-slate-600 dark:text-slate-300">This page hit an unexpected error. Reloading usually fixes it.</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
          Reload
        </button>
      </div>
    )
  }
}
