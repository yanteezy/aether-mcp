# Architecture

```text
 Claude Desktop / Claude Code / any MCP client
        │  starts the server as a child process
        │  stdin/stdout: newline-delimited JSON-RPC 2.0 (MCP)
        ▼
 ┌───────────────────────── dist/server.cjs ─────────────────────────┐
 │ main.ts      entry: warns on stderr if no vault, then serve()      │
 │ server.ts    readline loop → handle(msg) → reply                    │
 │              initialize · ping · tools/list · tools/call            │
 │              TOOLS: name, description, JSON Schema, annotations,    │
 │                     run(args) → text                                │
 │ vaultTools.ts  inVault() path guard · listFiles · readNote          │
 │                readCanvas (outline) · search · currentView          │
 │ canvas.ts      JSON Canvas 1.0 types, parseCanvas, nodesInGroup     │
 └──────────────────────────────────┬─────────────────────────────────┘
                                    │ read only (fs.promises)
                                    ▼
                   vault folder: *.md, *.canvas, attachments,
                   .aether/workspace.json  ◄── written by the Aether app
```

## Design decisions

- **No MCP SDK at run time.** The protocol surface the server needs (handshake, tool list, tool calls, errors) is small, so it is implemented directly in `server.ts`. The bundle is a single file with no dependencies, which is what a Claude Desktop extension and a desktop installer need. The official SDK is used only in tests, as an independent client that checks the server speaks the protocol correctly.
- **Read only by design.** Every tool only reads. This keeps the risk of letting a model see personal notes low: nothing can be changed or lost through the server.
- **One path guard.** Every path from the model goes through `inVault()`: `realpath` of the vault and of the target, and the target must be the vault or inside it. This also defeats `..`, absolute paths and symbolic links that point outside.
- **Text for the model, not raw JSON.** `read_canvas` turns a canvas into an outline a model can read: card text, layout, frames with their contents, the start of linked notes, and connections in words. Raw JSON Canvas would cost more context and say less.
- **"What I have open" through a file.** The server runs as a separate process, also when the app is closed. The app writes its open tabs and canvas selection to `.aether/workspace.json`; `current_view` reads it. No IPC, no shared memory, nothing to keep running.
- **Hidden folders stay hidden.** App data (`.aether`), the trash (`.trash`), Git and Obsidian settings are not listed, searched or read through a tool (`inVault()` refuses them). Only `current_view` reads `.aether/workspace.json`, and only that file.
- **The `.mcpb` is built without extra tools.** `scripts/build.mjs` writes the ZIP itself (stored entries, CRC-32 from `node:zlib`) with a manifest following MCPB 0.3, so the build needs nothing beyond esbuild.

## Origin

In the Aether desktop app (Electron) this server lives in `src/mcp/`, is bundled next to the app, and a "Claude" settings tab offers "Connect to Claude Desktop" (opens the `.mcpb`) and a copyable `claude mcp add` command. The settings tab and the code that writes `workspace.json` belong to the app and are not part of this repository; `demo-vault/.aether/workspace.json` stands in for them.

`src/canvas.ts` is the part of the app's JSON Canvas module the server uses, unchanged.

## Limits

- Search reads every note and canvas on each call (no index): fine for personal vaults of a few thousand notes, slower for very large ones.
- `read_note` returns at most 200,000 characters; `search` at most 50 hits; a note card in a canvas outline shows its first 600 characters.
- Text files are read as UTF-8.
