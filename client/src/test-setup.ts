import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// findBy*/waitFor default to 1 s. With the whole suite running in parallel, a busy machine can take
// longer than that to render, which made a few tests fail at random. 4 s removes the flakiness
// without hiding real failures (a missing element still fails, just a little later).
configure({ asyncUtilTimeout: 4000 })
