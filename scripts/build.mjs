// Builds the read-only MCP server into one CommonJS file, and packs it as a Claude Desktop extension (.mcpb).
// The server needs only Node; the bundle has no dependencies.
// `--prod`: minified.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
import { build } from 'esbuild'

const prod = process.argv.includes('--prod')

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/server.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  minify: prod,
  logLevel: 'warning',
})
await packMcpb()

/** dist/aether.mcpb: a ZIP (stored, no compression) with manifest.json and the server, per the MCPB manifest spec 0.3. */
async function packMcpb() {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const manifest = {
    manifest_version: '0.3',
    name: 'aether',
    display_name: 'Aether — notes and canvases',
    version: pkg.version,
    description: 'Read-only access to an Aether notes vault: notes, canvases, search and what is open in the app.',
    author: { name: 'Aether' },
    server: {
      type: 'node',
      entry_point: 'server/index.cjs',
      mcp_config: { command: 'node', args: ['${__dirname}/server/index.cjs'], env: { AETHER_VAULT: '${user_config.vault}' } },
    },
    user_config: {
      vault: { type: 'directory', title: 'Aether vault folder', description: 'The folder with your notes and canvases. Claude can only read it.', required: true },
    },
    tools: [
      { name: 'list_files', description: 'List notes, canvases and attachments' },
      { name: 'read_note', description: 'Read a Markdown note' },
      { name: 'read_canvas', description: 'Read a canvas as an outline of cards and connections' },
      { name: 'search', description: 'Search notes and canvas cards' },
      { name: 'current_view', description: 'What is open and selected in the app now' },
    ],
    compatibility: { runtimes: { node: '>=18.0.0' } },
  }
  const files = [
    ['manifest.json', Buffer.from(JSON.stringify(manifest, null, 2))],
    ['server/index.cjs', await readFile('dist/server.cjs')],
  ]
  // minimal ZIP writer: local headers + central directory, method 0 (stored)
  const locals = [], centrals = []
  let offset = 0
  for (const [name, data] of files) {
    const n = Buffer.from(name, 'utf8'), crc = crc32(data) >>> 0
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6)
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26)
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8)
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42)
    locals.push(head, n, data); centrals.push(cen, n)
    offset += 30 + n.length + data.length
  }
  const dir = Buffer.concat(centrals)
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16)
  await mkdir('dist', { recursive: true })
  await writeFile('dist/aether.mcpb', Buffer.concat([...locals, dir, end]))
}
