# Testing

```bash
npm ci
npm run typecheck   # TypeScript, no emit
npm test            # builds dist/, then runs every test with Vitest
npm run demo        # manual check: real stdio session on ./demo-vault
```

CI (`.github/workflows/test.yml`) runs the same on Ubuntu and Windows with Node 22.

## Scenarios

### `test/server.test.ts` — tools and protocol, in-process

A temporary vault with Unicode names, a sub-folder, `.aether` and `.trash` folders, a note, a canvas and a `workspace.json`.

| Scenario | Expected |
| --- | --- |
| `list_files` on the whole vault and on one folder | all files, sorted; nothing from `.aether` or `.trash` |
| `read_note` on a note | its exact text |
| `read_note` on `../outside.md`, an absolute path, `..\..\Windows\win.ini` | `isError: true` for each |
| `read_note` on `.trash/…`, `.aether/workspace.json`, `Folder/../.trash/…`; `list_files` on `.trash` | `path is in a hidden folder` |
| `read_canvas` | card text, position, size, colour name, tags, frame contents, start of the linked note, connection with sides and label |
| `search`, any letter case | hits in notes and in canvas cards; a word that exists only in `.trash` is not found |
| `current_view` | active file, selected cards, the selected card marked `SELECTED` |
| raw stdio: `initialize`, a notification, `tools/list`, an unknown method, a line that is not JSON | 4 answers (none for the notification); five read-only tools; errors `-32601` and `-32700` |

### `test/stdio.test.ts` — the built server, with the official MCP client

`dist/server.cjs` runs as a child process on `demo-vault`; `@modelcontextprotocol/sdk`'s `Client` with `StdioClientTransport` talks to it.

| Scenario | Expected |
| --- | --- |
| connect | handshake succeeds; server `aether` 1.0.0 |
| `listTools` | the five tools, all `readOnlyHint: true`, `destructiveHint: false` |
| each tool on the demo vault | the demo notes, search hits, the canvas outline, the current view |
| `read_note` on `../package.json` | tool error `path is outside the vault` (the file exists — it is refused, not missing) |
| blank `search` | tool error |
| unknown tool `write_note` | the client rejects the call (`Unknown tool`) |

### `test/mcpb.test.ts` — the Claude Desktop extension

| Scenario | Expected |
| --- | --- |
| read `dist/aether.mcpb` as a ZIP | entries `manifest.json` and `server/index.cjs`, stored, CRC-32 correct |
| compare the packed server | byte-for-byte the built `dist/server.cjs` |
| manifest | MCPB 0.3, the package version, `AETHER_VAULT` from `user_config.vault` (a required folder), the same tool names as the server |

## Not covered by automated tests

- Installing `dist/aether.mcpb` in Claude Desktop.
- Adding the server to Claude Code and asking Claude questions.
- macOS and Linux file systems beyond what CI on Ubuntu shows.
