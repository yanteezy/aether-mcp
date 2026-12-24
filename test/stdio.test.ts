// @vitest-environment node
// The built server (dist/server.cjs, made by `npm test` before it runs) as a separate process,
// spoken to by the official MCP TypeScript SDK client — the same way Claude Desktop / Claude Code run it.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const text = (r: unknown) => ((r as { content: { type: string; text: string }[] }).content[0].text)
let client: Client

beforeAll(async () => {
  client = new Client({ name: 'aether-mcp-test', version: '1.0.0' })
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ['dist/server.cjs', 'demo-vault'], stderr: 'pipe' }))
})
afterAll(() => client.close())

describe('built server over stdio, with the official MCP client', () => {
  it('handshakes and lists five read-only tools', async () => {
    expect(client.getServerVersion()).toMatchObject({ name: 'aether', version: '1.0.0' })
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name)).toEqual(['list_files', 'read_note', 'read_canvas', 'search', 'current_view'])
    expect(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === false)).toBe(true)
  })

  it('answers every tool on the demo vault', async () => {
    expect(text(await client.callTool({ name: 'list_files', arguments: {} })).split('\n')).toEqual([
      'Board.canvas',
      'Ideas.md',
      'Projects/Launch plan.md',
      'Welcome.md',
    ])
    expect(text(await client.callTool({ name: 'read_note', arguments: { path: 'Projects/Launch plan.md' } }))).toContain('Launch on Friday')
    expect(text(await client.callTool({ name: 'search', arguments: { query: 'LAUNCH' } }))).toContain('Projects/Launch plan.md: ')
    expect(text(await client.callTool({ name: 'search', arguments: { query: 'ship' } }))).toContain('Board.canvas card [idea]')
    const board = text(await client.callTool({ name: 'read_canvas', arguments: { path: 'Board.canvas' } }))
    expect(board).toContain('[idea] "Quick thought" — text at (0, 0), 260×140, color green, tags #launch')
    expect(board).toContain('contains: idea, plan')
    expect(board).toContain('"Quick thought" (right) → note "Projects/Launch plan.md" (left) — "leads to"')
    const view = text(await client.callTool({ name: 'current_view', arguments: {} }))
    expect(view).toContain('Active: Board.canvas')
    expect(view).toContain('Selected on Board.canvas: idea')
  })

  it('reports bad input as a tool error, not a crash', async () => {
    const outside = await client.callTool({ name: 'read_note', arguments: { path: '../package.json' } })
    expect(outside.isError).toBe(true)
    expect(text(outside)).toBe('path is outside the vault')
    expect((await client.callTool({ name: 'search', arguments: { query: ' ' } })).isError).toBe(true)
    await expect(client.callTool({ name: 'write_note', arguments: {} })).rejects.toThrow(/Unknown tool/)
  })
})
