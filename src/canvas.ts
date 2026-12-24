/**
 * JSON Canvas 1.0 (jsoncanvas.org, the `.canvas` format of Obsidian): parse, serialize, geometry.
 * Unknown fields on the file, nodes and edges are kept as they are, so other apps' data survives our saves.
 */

export type Side = 'top' | 'right' | 'bottom' | 'left'
export type CanvasColor = string // '1'…'6' (presets) or '#rrggbb'

export interface CanvasNodeBase {
  id: string
  x: number
  y: number
  width: number
  height: number
  color?: CanvasColor
  [key: string]: unknown
}
export interface TextNode extends CanvasNodeBase { type: 'text'; text: string }
export interface FileNode extends CanvasNodeBase { type: 'file'; file: string; subpath?: string }
export interface LinkNode extends CanvasNodeBase { type: 'link'; url: string }
export interface GroupNode extends CanvasNodeBase { type: 'group'; label?: string }
export type CanvasNode = TextNode | FileNode | LinkNode | GroupNode

export interface CanvasEdge {
  id: string
  fromNode: string
  fromSide?: Side
  fromEnd?: 'none' | 'arrow'
  toNode: string
  toSide?: Side
  toEnd?: 'none' | 'arrow'
  color?: CanvasColor
  label?: string
  [key: string]: unknown
}

export interface CanvasData {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  [key: string]: unknown
}

/** Empty text is an empty canvas (a new file); anything else must be a JSON object. Throws on broken files. */
export function parseCanvas(text: string): CanvasData {
  if (!text.trim()) return { nodes: [], edges: [] }
  const data = JSON.parse(text.replace(/^﻿/, '')) // a byte-order mark (Windows Notepad) is not JSON
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Canvas file is not a JSON object')
  const nodes = Array.isArray(data.nodes) ? data.nodes : []
  const edges = Array.isArray(data.edges) ? data.edges : []
  for (const n of nodes) for (const k of ['x', 'y', 'width', 'height'] as const) n[k] = Number(n[k]) || 0
  const ids = new Set(nodes.map((n: CanvasNode) => n.id))
  return { ...data, nodes, edges: edges.filter((e: CanvasEdge) => ids.has(e.fromNode) && ids.has(e.toNode)) }
}

export interface Rect { x: number; y: number; width: number; height: number }

export const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height

/** Nodes fully inside a group move with it. */
export const nodesInGroup = (data: CanvasData, group: GroupNode) => data.nodes.filter((n) => n !== group && contains(group, n))
