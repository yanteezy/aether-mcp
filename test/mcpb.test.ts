// @vitest-environment node
// dist/aether.mcpb (made by `npm test` before it runs): a valid ZIP whose manifest matches the server.
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { TOOLS } from '../src/server.js'

/** Entries of a ZIP that stores files uncompressed, read from its central directory. */
function readZip(zip: Buffer) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  const count = zip.readUInt16LE(end + 10)
  let at = zip.readUInt32LE(end + 16)
  const entries = new Map<string, Buffer>()
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50)
    const [method, crc, size, nameLen, extraLen, commentLen, local] = [
      zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 24),
      zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42),
    ]
    const name = zip.toString('utf8', at + 46, at + 46 + nameLen)
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const data = zip.subarray(start, start + size)
    expect(method).toBe(0)
    expect(crc32(data) >>> 0).toBe(crc)
    entries.set(name, data)
    at += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

describe('Claude Desktop extension (.mcpb)', () => {
  const entries = readZip(readFileSync('dist/aether.mcpb'))

  it('holds the manifest and the very server that was built', () => {
    expect([...entries.keys()]).toEqual(['manifest.json', 'server/index.cjs'])
    expect(entries.get('server/index.cjs')!.equals(readFileSync('dist/server.cjs'))).toBe(true)
  })

  it('declares the same tools as the server, and asks the user for the vault folder', () => {
    const manifest = JSON.parse(entries.get('manifest.json')!.toString('utf8'))
    expect(manifest).toMatchObject({
      manifest_version: '0.3',
      version: JSON.parse(readFileSync('package.json', 'utf8')).version,
      server: { type: 'node', entry_point: 'server/index.cjs', mcp_config: { env: { AETHER_VAULT: '${user_config.vault}' } } },
      user_config: { vault: { type: 'directory', required: true } },
    })
    expect(manifest.tools.map((t: { name: string }) => t.name)).toEqual(TOOLS.map((t) => t.name))
  })
})
