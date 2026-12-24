// Demo client: starts the built server (dist/server.cjs) on a vault and calls every tool once over stdio,
// the way Claude Desktop or Claude Code would. No dependencies.
//   npm run demo                 (uses AETHER_VAULT from .env, or ./demo-vault)
//   node scripts/demo.mjs <vault folder>
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'

if (existsSync('.env')) process.loadEnvFile('.env')
const vault = process.argv[2] || process.env.AETHER_VAULT || 'demo-vault'
if (!existsSync('dist/server.cjs')) {
  console.error('dist/server.cjs is missing: run `npm run build` first.')
  process.exit(1)
}

const server = spawn(process.execPath, ['dist/server.cjs', vault], { stdio: ['pipe', 'pipe', 'inherit'] })
const waiting = new Map()
createInterface({ input: server.stdout }).on('line', (line) => {
  const msg = JSON.parse(line)
  waiting.get(msg.id)?.(msg)
  waiting.delete(msg.id)
})
let next = 1
const request = (method, params) =>
  new Promise((resolve, reject) => {
    const id = next++
    const timer = setTimeout(() => reject(new Error(`${method}: no answer`)), 5000)
    waiting.set(id, (msg) => {
      clearTimeout(timer)
      if (msg.error) reject(new Error(`${method}: ${msg.error.message}`))
      else resolve(msg.result)
    })
    server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  })

try {
  const init = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aether-mcp-demo', version: '1.0.0' } })
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
  console.log(`Connected to ${init.serverInfo.name} ${init.serverInfo.version} (protocol ${init.protocolVersion}), vault: ${vault}\n`)
  const { tools } = await request('tools/list')
  console.log(`Tools: ${tools.map((t) => t.name).join(', ')}\n`)
  const calls = [
    ['list_files', {}],
    ['read_note', { path: 'Welcome.md' }],
    ['search', { query: 'launch' }],
    ['read_canvas', { path: 'Board.canvas' }],
    ['current_view', {}],
    ['read_note', { path: '../outside.md' }],
  ]
  for (const [name, args] of calls) {
    const result = await request('tools/call', { name, arguments: args })
    console.log(`── ${name} ${JSON.stringify(args)}${result.isError ? '  (error, as expected)' : ''}`)
    console.log(`${result.content.map((c) => c.text).join('\n')}\n`)
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  server.stdin.end()
}
