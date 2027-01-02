import { move, stateKey } from '../core/game'
import type { Board } from './types'
import { Poset } from '../core/poset'

export type Mark = '候補' | '除外' | '目印'
export interface Note {
  pn: '' | 'P' | 'N'
  sg: string
  text: string
  marks: Record<string, Mark>
}
export type Branch = { id: number; parent: number | null; move: string; mask: string; star: boolean }
export type Tree = {
  piles?: { active: number; trees: Record<number, Tree> }
  board: string
  cursor: number
  next: number
  nodes: Branch[]
  redo: number[]
  notes: Record<string, Note>
}
export const emptyNote: Note = { pn: '', sg: '', text: '', marks: {} }
export const maxBranches = 512
const maxNotes = 8192
export function annotate(t: Tree, p: Poset, id: string, pn: Note['pn']): Tree {
  if (t.board !== stateKey(p)) throw Error('盤面が異なります')
  const step = move(p, BigInt(current(t).mask), id)
  if (step.kind === 'poison') return t
  const key = String(step.remaining)
  const original = t.notes[key] ?? emptyNote
  if (original.pn === pn) return t
  const notes = { ...t.notes, [key]: { ...original, pn } }
  if (!pn && !original.text && !original.sg && !Object.keys(original.marks).length) delete notes[key]
  if (Object.keys(notes).length > maxNotes - maxBranches && !t.notes[key] && pn)
    throw Error('手動記録の上限です')
  return { ...t, notes }
}
export function createTree(p: Poset): Tree {
  return {
    board: stateKey(p),
    cursor: 0,
    next: 1,
    nodes: [{ id: 0, parent: null, move: '', mask: String(p.all), star: false }],
    redo: [],
    notes: {},
  }
}
export const current = (t: Tree) => t.nodes.find((n) => n.id === t.cursor)!
export const note = (t: Tree) => t.notes[current(t).mask] ?? emptyNote
export function write(t: Tree, patch: Partial<Note>): Tree {
  return { ...t, notes: { ...t.notes, [current(t).mask]: { ...note(t), ...patch } } }
}
export function mark(t: Tree, id: string, kind: Mark | null) {
  const marks = { ...note(t).marks }
  if (kind) marks[id] = kind
  else delete marks[id]
  return write(t, { marks })
}
export function go(t: Tree, cursor: number): Tree {
  if (!t.nodes.some((n) => n.id === cursor)) throw Error('未知の分岐')
  return { ...t, cursor, redo: [] }
}
export function extend(t: Tree, p: Poset, id: string): Tree | null {
  if (t.board !== stateKey(p)) throw Error('盤面が異なります')
  const parent = t.cursor
  const child = t.nodes.find((n) => n.parent === parent && n.move === id)
  if (child) return go(t, child.id)
  if (t.nodes.length >= maxBranches) throw Error('探索上限です。不要な分岐を削除してください。')
  const step = move(p, BigInt(current(t).mask), id)
  if (step.kind === 'poison') return null
  const node = { id: t.next, parent, move: id, mask: String(step.remaining), star: false }
  return { ...t, nodes: [...t.nodes, node], cursor: t.next, next: t.next + 1, redo: [] }
}
export function undo(t: Tree): Tree {
  const parent = current(t).parent
  return parent === null ? t : { ...t, cursor: parent, redo: [...t.redo, t.cursor] }
}
export function redo(t: Tree): Tree {
  const id = t.redo.at(-1)
  return id === undefined ? t : { ...t, cursor: id, redo: t.redo.slice(0, -1) }
}
export function bookmark(t: Tree): Tree {
  return { ...t, nodes: t.nodes.map((n) => (n.id === t.cursor ? { ...n, star: !n.star } : n)) }
}
export function prune(t: Tree, id: number): Tree {
  const parent = t.nodes.find((n) => n.id === id)?.parent
  if (parent == null) return t
  const gone = new Set([id])
  for (const n of t.nodes) if (n.parent !== null && gone.has(n.parent)) gone.add(n.id)
  const nodes = t.nodes.filter((n) => !gone.has(n.id))
  const kept = new Set(nodes.map((n) => n.mask))
  const removed = new Set(t.nodes.filter((n) => gone.has(n.id)).map((n) => n.mask))
  const notes = Object.fromEntries(
    Object.entries(t.notes).filter(([k]) => kept.has(k) || !removed.has(k)),
  )
  return { ...t, cursor: gone.has(t.cursor) ? parent : t.cursor, nodes, notes, redo: [] }
}

// The definition is fixed per tree. Decimal masks are exact within that namespace.
// Replay every edge before accepting a persisted cursor, mark or memo.
export function validateTree(t: Tree, p: Poset, sum?: Board) {
  if (t.piles !== undefined) {
    const { active, trees } = t.piles
    if (
      !sum?.piles ||
      !Number.isInteger(active) ||
      !trees ||
      typeof trees !== 'object' ||
      Array.isArray(trees) ||
      (active !== 0 && !Object.hasOwn(trees, active))
    )
      throw Error('山の指定が不正です')
    for (const [index, tree] of Object.entries(trees)) {
      if (!/^[1-9]\d*$/.test(index)) throw Error('山番号が不正です')
      validateTree(tree, new Poset(pileBoard(sum, Number(index))))
    }
  }
  if (
    t.board !== stateKey(p) ||
    !Array.isArray(t.nodes) ||
    !t.nodes.length ||
    t.nodes.length > maxBranches ||
    !Array.isArray(t.redo) ||
    !Number.isSafeInteger(t.next)
  )
    throw Error('探索木が不正です')
  const map = new Map<number, Branch>()
  const states = new Set<string>()
  let last = -1
  for (const n of t.nodes) {
    if (
      !Number.isSafeInteger(n.id) ||
      n.id <= last ||
      n.id >= t.next ||
      typeof n.star !== 'boolean' ||
      typeof n.move !== 'string'
    )
      throw Error('分岐が不正です')
    if (last === -1) {
      if (n.id !== 0 || n.parent !== null || n.mask !== String(p.all) || n.move !== '')
        throw Error('初期局面が不正です')
    } else {
      const parent = map.get(n.parent!)
      if (!parent) throw Error('親局面が不正です')
      const step = move(p, BigInt(parent.mask), n.move)
      if (step.kind === 'poison' || String(step.remaining) !== n.mask) throw Error('着手が不正です')
    }
    last = n.id
    map.set(n.id, n)
    states.add(n.mask)
  }
  if (!map.has(t.cursor) || t.redo.length > t.nodes.length) throw Error('現在地が不正です')
  let from = t.cursor
  for (const id of [...t.redo].reverse()) {
    if (map.get(id)?.parent !== from) throw Error('履歴が不正です')
    from = id
  }
  if (
    !t.notes ||
    Array.isArray(t.notes) ||
    typeof t.notes !== 'object' ||
    Object.keys(t.notes).length > maxNotes
  )
    throw Error('記録数が不正です')
  for (const [mask, n] of Object.entries(t.notes)) {
    if (!/^(0|[1-9]\d{0,77})$/.test(mask)) throw Error('記録の局面が不正です')
    // A direct annotation need not have a tree node. Every ideal containing
    // the fixed region is reachable by deleting minimal excluded elements.
    p.validate(BigInt(mask))
    if (
      (!states.has(mask) && (n.text !== '' || n.sg !== '' || Object.keys(n.marks).length !== 0)) ||
      !['', 'P', 'N'].includes(n.pn) ||
      typeof n.text !== 'string' ||
      n.text.length > 2000 ||
      typeof n.sg !== 'string' ||
      !/^\d{0,4}$/.test(n.sg)
    )
      throw Error('手動記録が不正です')
    for (const [id, v] of Object.entries(n.marks))
      if (!(p.bit(id) & BigInt(mask)) || !['目印', '候補', '除外'].includes(v))
        throw Error('印が不正です')
  }
}

// Original tagged ids keep two visually identical piles in separate namespaces.
export function pileBoard(board: Board, index: number): Board {
  const nodes = board.piles?.[index - 1]
  if (!nodes) throw Error('山がありません')
  const inPile = (id: string) => nodes.includes(id)
  if (board.relations.some(([a, b]) => inPile(a) !== inPile(b))) throw Error('独立した山ではありません')
  return {
    nodes,
    relations: board.relations.filter(([a]) => inPile(a)),
    poison: board.poison?.filter(inPile) ?? [],
  }
}

// Read-only lookup. Never create branches or infer a parent label.
export function destinations(t: Tree, p: Poset) {
  if (t.board !== stateKey(p)) throw Error('盤面が異なります')
  const mask = BigInt(current(t).mask),
    found = new Map<string, Note>()
  for (const id of p.ids(mask & ~p.poison)) {
    const step = move(p, mask, id)
    if (step.kind === 'poison') continue
    const record = t.notes[String(step.remaining)]
    if (record) found.set(id, record)
  }
  return found
}
