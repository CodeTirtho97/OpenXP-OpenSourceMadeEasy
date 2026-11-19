import { useQuery } from '@tanstack/react-query'
import { fetchHealth } from '../api/health'

export default function Home() {
  const { data, error, isPending } = useQuery({ queryKey: ['health'], queryFn: fetchHealth })

  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-3xl font-bold">OSS Quest</h1>
      <p className="mt-2 text-slate-600">Find issues that fit your level. Get merged. Level up.</p>
      <p className="mt-6 text-sm" data-testid="health">
        {isPending && 'Checking server…'}
        {error && 'Server unreachable'}
        {data && `Server ok · database ${data.db}`}
      </p>
    </main>
  )
}
