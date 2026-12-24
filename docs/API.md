# API

Aether MCP speaks the [Model Context Protocol](https://modelcontextprotocol.io/specification) over **stdio**: one JSON-RPC 2.0 message per line on stdin and stdout. stdout carries only protocol messages; anything meant for people goes to stderr.

Start: `node dist/server.cjs <vault folder>` or `AETHER_VAULT=<vault folder> node dist/server.cjs`.

## Methods

| Method | Answer |
| --- | --- |
| `initialize` | `protocolVersion` (the client's, or `2025-06-18`), `capabilities: { tools: {} }`, `serverInfo: { name: "aether", version: "1.0.0" }`, and short `instructions` for the model |
| `ping` | `{}` |
| `tools/list` | the five tools below, with JSON Schema inputs and annotations |
| `tools/call` | `{ content: [{ type: "text", text }] }`; a failed call adds `isError: true` and the reason as text |
| any notification (no `id`) | no answer |
| anything else | error `-32601` (method not found) |
| a line that is not JSON | error `-32700` (parse error), `id: null` |
| `tools/call` with an unknown tool | error `-32602` |

Every tool has the annotations `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`.

Paths are **vault-relative** with forward slashes, e.g. `Projects/Launch plan.md`.

## Tools

### `list_files`

Input: `{ "folder"?: string }` — a vault-relative folder; empty or missing for the whole vault.

Output: one path per line, sorted; hidden (dot-) folders and `node_modules` skipped. `The vault is empty.` when there is nothing.

### `read_note`

Input: `{ "path": string }` (required).

Output: the file's text, frontmatter included. Longer than 200,000 characters: cut, with a note saying how long it is.

Errors: `path is required`, `not found: <path>`, `path is outside the vault`, `path is in a hidden folder`.

### `read_canvas`

Input: `{ "path": string }` (required) — a `.canvas` file (JSON Canvas 1.0).

Output: an outline.

```text
Canvas Board.canvas: 4 cards, 1 connections.

- [<id>] <title> — <type> at (x, y), w×h[, color <name>][, tags …][, style …][, pinned]
    <text of a text card, indented>
    contains: <ids>                  (frames: the cards fully inside)
    <start of the note>              (note cards: first 600 characters)

Connections:
- <from> (<side>) → <to> (<side>)[ — "<label>"][, color <name>]
```

Colours `1`–`6` are shown as red, orange, yellow, green, cyan, purple; others as given. `aether-tags`, `aether-style` and `aether-locked` are extra card fields the Aether app writes; other apps simply don't have them. A connection to a card that does not exist is left out.

### `search`

Input: `{ "query": string }` (required, not blank).

Output: one hit per line, up to 50: `<path>: <snippet>` for notes (text or file name), `<path> card [<id>]: <snippet>` for canvas cards and frames. `Nothing found for "<query>".` when there is no hit.

### `current_view`

Input: none.

Output: the open tabs, the active one, and — when cards are selected on an open canvas — their ids and that canvas as an outline with the selected cards marked `SELECTED`.

Source: `<vault>/.aether/workspace.json`, which the Aether app writes:

```json
{
  "tabs": [{ "file": "Welcome.md", "mode": "source" }, { "file": "Board.canvas", "mode": "source" }],
  "active": 1,
  "selection": { "canvas": "Board.canvas", "cards": ["idea"] }
}
```

Without that file: `No open tabs recorded (...)`.

## No vault

If neither an argument nor `AETHER_VAULT` is given, the server still starts (and says so on stderr); every `tools/call` answers `isError: true` with how to set the vault.
