# Aether MCP

A small, dependency-free **[Model Context Protocol](https://modelcontextprotocol.io) server** that gives Claude (Claude Desktop, Claude Code or any MCP client) **read-only** access to a notes vault: Markdown notes, [JSON Canvas](https://jsoncanvas.org) boards, full-text search, and what the user has open in the note-taking app right now.

It was extracted from **Aether**, a desktop note-taking prototype (Electron, Obsidian-compatible vaults), where it powers the "Claude" connection. This repository contains only the MCP part, so it can be read, run and tested on its own.

> **Built with AI-assisted development.** The code, tests and docs were written together with an AI coding assistant (Claude Code) and reviewed, run and tested by a person.

## What it does

| Tool | What Claude gets |
| --- | --- |
| `list_files` | Every note (`.md`), canvas (`.canvas`) and attachment, as vault-relative paths; optionally one folder |
| `read_note` | One Markdown note, frontmatter included (cut at 200,000 characters) |
| `read_canvas` | A canvas as a readable outline: cards with text, position, size, colour and tags; frames with what they contain; note cards with the start of their note; connections with sides and labels |
| `search` | Case-insensitive search in note text, file names, and canvas cards and frames, with a snippet per hit (up to 50) |
| `current_view` | What the app has open: tabs, the active file, and the cards selected on the open canvas, so "summarise this card" works |

All tools are marked `readOnlyHint: true`, `destructiveHint: false`. The server never writes to the vault.

### Safety

- **Read only.** No tool changes, creates or deletes a file.
- **Stays inside the vault.** Every path is resolved with `realpath` and must stay under the vault folder: no `..`, no absolute paths, no symbolic links pointing outside.
- **Hidden folders are off limits.** `.aether`, `.trash`, `.git`, `.obsidian` and other dot-folders, plus `node_modules`, are never listed, searched or read, not even by a guessed path. The one exception is `current_view`, which reads the app's `.aether/workspace.json` itself.
- **No network, no keys.** The server talks only over stdio to the MCP client that started it. It needs no API keys, tokens or accounts.

## Status

**Implemented and tested** (see [docs/TESTING.md](docs/TESTING.md)):

- MCP over stdio (newline-delimited JSON-RPC 2.0): `initialize`, `ping`, `tools/list`, `tools/call`; notifications get no answer; unknown methods and broken JSON get proper JSON-RPC errors.
- The five read-only tools above.
- One-file bundle (`dist/server.cjs`, plain Node ≥ 18 at run time).
- A Claude Desktop extension `dist/aether.mcpb` (MCPB manifest 0.3) that asks the user for the vault folder on install.
- Tests: tool behaviour, path safety, the stdio protocol, the built server driven by the **official MCP TypeScript SDK client**, and the `.mcpb` package.

**Not implemented** (ideas only, not part of this code):

- Writing to the vault (creating or editing notes).
- MCP resources, prompts, or an HTTP / SSE transport.
- A signed `.mcpb` or a published npm package.
- Any AI model calls of its own: the server only provides data; the AI runs in the MCP client.

**Not verified here:** installing `dist/aether.mcpb` in Claude Desktop and adding the server to Claude Code were not re-tested in this repository. The commands below follow the documented formats of those clients.

## Stack

- TypeScript, Node.js built-ins only (`fs`, `path`, `readline`) — no runtime dependencies
- [esbuild](https://esbuild.github.io) to bundle the server into one CommonJS file
- [Vitest](https://vitest.dev) for tests, [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) as a test-only client
- GitHub Actions for CI (Ubuntu and Windows)

## Quick start

Requirements: **Node.js 22.12 or newer** to build (the build uses `zlib.crc32`); the built server runs on Node 18+.

```bash
npm ci
npm test        # builds, then runs all tests
npm run demo    # builds, starts the server on ./demo-vault and calls every tool
```

`npm run demo` prints exactly what an MCP client receives. A shortened run:

```text
Connected to aether 1.0.0 (protocol 2025-06-18), vault: demo-vault

Tools: list_files, read_note, read_canvas, search, current_view

── read_canvas {"path":"Board.canvas"}
Canvas Board.canvas: 4 cards, 1 connections.

- [frame] frame "This week" — group at (-20, -60), 700×300
    contains: idea, plan
- [idea] "Quick thought" — text at (0, 0), 260×140, color green, tags #launch
    Quick thought
    Ship the MCP demo
- [plan] note "Projects/Launch plan.md" — file at (360, 0), 300×200
    # Launch plan
    ...
Connections:
- "Quick thought" (right) → note "Projects/Launch plan.md" (left) — "leads to"

── current_view {}
Open tabs: Welcome.md, Board.canvas
Active: Board.canvas
Selected on Board.canvas: idea

── read_note {"path":"../outside.md"}  (error, as expected)
not found: ../outside.md
```

To try your own vault: `cp .env.example .env`, set `AETHER_VAULT`, run `npm run demo`. Any folder of Markdown files works (an Obsidian vault too); `current_view` needs the Aether app, which keeps `.aether/workspace.json` up to date.

## Use it with Claude

Build first (`npm run build`), then point the client at `dist/server.cjs`. The vault folder is the first argument or the `AETHER_VAULT` environment variable.

**Claude Code**

```bash
claude mcp add aether -- node /absolute/path/to/aether-mcp/dist/server.cjs /absolute/path/to/your/vault
```

**Claude Desktop**, either:

- open `dist/aether.mcpb` (Claude Desktop shows its install dialog and asks for the vault folder), or
- add the server to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "aether": {
      "command": "node",
      "args": ["/absolute/path/to/aether-mcp/dist/server.cjs"],
      "env": { "AETHER_VAULT": "/absolute/path/to/your/vault" }
    }
  }
}
```

Then ask, for example: *"What is on my Board canvas?"*, *"Find my notes about the launch"*, or *"Summarise the card I have selected."*

## Project structure

```text
src/
  server.ts       MCP protocol: JSON-RPC handling, the tool list, the stdio loop
  vaultTools.ts   what the tools do: file access inside the vault, canvas outline, search, current view
  canvas.ts       JSON Canvas 1.0 types and parsing (from the Aether app)
  main.ts         entry point of the bundle
scripts/
  build.mjs       bundles dist/server.cjs and packs dist/aether.mcpb
  demo.mjs        demo MCP client: starts the server and calls every tool
test/             unit, protocol, SDK-client and package tests
demo-vault/       made-up example notes, a canvas and an app workspace file
docs/             API, architecture, testing
```

More detail: [docs/API.md](docs/API.md) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/TESTING.md](docs/TESTING.md)

## Configuration

| Variable | Meaning |
| --- | --- |
| `AETHER_VAULT` | The vault folder the server may read. A command-line argument takes precedence. Without either, the server still starts and every tool answers with an error that says how to set it. |

There are no secrets to configure. `.env.example` is only for `npm run demo`.

## License

No license has been chosen yet. Until one is added, all rights are reserved by the author.
