// Waits until something is listening on localhost:<port> (default 4000), then exits.
// `npm run dev` uses it so Vite starts only once the API is up, instead of logging proxy errors (ECONNREFUSED).
import net from 'node:net'

const port = Number(process.argv[2] ?? 4000)
const giveUpAt = Date.now() + 120_000

function attempt() {
  const socket = net.connect({ port, host: 'localhost' })
  socket.once('connect', () => {
    socket.end()
    process.exit(0)
  })
  socket.once('error', () => {
    socket.destroy()
    if (Date.now() > giveUpAt) {
      console.error(`Gave up waiting for the server on port ${port}; starting anyway.`)
      process.exit(0)
    }
    setTimeout(attempt, 300)
  })
}
attempt()
