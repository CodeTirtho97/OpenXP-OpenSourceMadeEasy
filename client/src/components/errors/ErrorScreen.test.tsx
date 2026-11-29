import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { classifyError } from '../../api/outage'
import ErrorScreen from './ErrorScreen'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const show = (error: unknown, onRetry?: () => void) =>
  render(
    <MemoryRouter>
      <ErrorScreen error={error} onRetry={onRetry} />
    </MemoryRouter>,
  )

test('classifies each kind of failure', () => {
  expect(classifyError(new TypeError('Failed to fetch')).kind).toBe('server-down')
  expect(classifyError(new ApiError(502, {})).kind).toBe('server-down') // a proxy's bare 502
  expect(classifyError(new ApiError(503, { code: 'DB_UNAVAILABLE' })).kind).toBe('db-down')
  expect(classifyError(new ApiError(500, { code: 'SERVER_ERROR', requestId: 'req-42' }))).toEqual({ kind: 'server-error', requestId: 'req-42' })
  expect(classifyError(new Error('x is undefined')).kind).toBe('crash')
  vi.stubGlobal('navigator', { ...navigator, onLine: false })
  expect(classifyError(new TypeError('Failed to fetch')).kind).toBe('offline')
})

test('a down database shows the broken link to the save vault and reassures that progress is safe', () => {
  show(new ApiError(503, { code: 'DB_UNAVAILABLE' }), () => undefined)
  expect(screen.getByRole('heading', { name: 'Save vault offline' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Connection: you online, OpenXP server online, save vault unreachable' })).toBeInTheDocument()
  expect(screen.getByText(/Your progress is safe/)).toBeInTheDocument()
  expect(screen.getByText(/Retrying on its own in 5s/)).toBeInTheDocument()
})

test('a 500 shows the crash code to report, with a copy button', () => {
  show(new ApiError(500, { code: 'SERVER_ERROR', requestId: 'req-42' }))
  expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
  expect(screen.getByText('req-42')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
  expect(screen.queryByText(/Retrying on its own/)).not.toBeInTheDocument() // a 500 doesn't fix itself
})

test('the only button is Reload, and it reloads the page', () => {
  const reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
  show(new TypeError('Failed to fetch'), () => undefined)
  expect(screen.getByRole('heading', { name: "Can't reach OpenXP" })).toBeInTheDocument()
  expect(screen.getAllByRole('button')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
  expect(reload).toHaveBeenCalledTimes(1)
})

test('reconnects on its own once /api/health says the server is back', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, db: 'up' }) }))
  vi.stubGlobal('fetch', fetch)
  const onRetry = vi.fn()
  show(new TypeError('Failed to fetch'), onRetry)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000)
  })
  expect(fetch).toHaveBeenCalledWith('/api/health', expect.anything())
  expect(onRetry).toHaveBeenCalledTimes(1)
})

test('a database outage waits for the database, not just the server', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, db: 'down' }) }))
  vi.stubGlobal('fetch', fetch)
  const onRetry = vi.fn()
  show(new ApiError(503, { code: 'DB_UNAVAILABLE' }), onRetry)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000)
  })
  expect(fetch).toHaveBeenCalled()
  expect(onRetry).not.toHaveBeenCalled()
  expect(screen.getByText(/Retrying on its own in 10s/)).toBeInTheDocument() // backs off
})
