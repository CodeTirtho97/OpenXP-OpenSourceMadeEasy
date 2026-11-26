import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { fetchHealth } from '../api/health'

export default function Home() {
  const { data, error, isPending } = useQuery({ queryKey: ['health'], queryFn: fetchHealth })

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 p-8 text-white">
        <h1 className="text-4xl font-extrabold tracking-tight">OpenXP</h1>
        <p className="mt-2 text-lg text-indigo-100">Open Source. Made Fun.</p>
        <p className="mt-4 max-w-xl text-indigo-50">
          Find open-source issues that fit your level, get your pull requests merged, earn XP and level up.
        </p>
        <Link to="/how-it-works" className="mt-6 inline-block rounded-md bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
          See how points work
        </Link>
      </section>
      <p className="text-sm text-slate-500 dark:text-slate-400" data-testid="health">
        {isPending && 'Checking server…'}
        {error && 'Server unreachable'}
        {data && `Server ok · database ${data.db}`}
      </p>
    </div>
  )
}
