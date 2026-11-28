import { Component, type ReactNode } from 'react'
import { buttonClass } from './ui/buttonClass'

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
      <div role="alert" className="mx-auto max-w-md space-y-4 py-16 text-center">
        <p className="font-mono text-sm text-danger">✗ runtime error</p>
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="text-muted">This page hit an unexpected error. Reloading usually fixes it.</p>
        <button type="button" onClick={() => window.location.reload()} className={buttonClass('primary', 'md')}>
          Reload
        </button>
      </div>
    )
  }
}
