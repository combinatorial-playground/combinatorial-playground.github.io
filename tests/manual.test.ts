import { it, expect } from 'vitest'
import { Poset } from '../src/core/poset'
import {
  destinations,
  pileBoard,
  note,
  current,
  extend,
  createTree,
  write,
  mark,
  prune,
  undo,
  redo,
  go,
  bookmark,
  validateTree,
} from '../src/puzzle/manual'
const p = new Poset({ nodes: ['a', 'b', 'c', 'd'], relations: [['a', 'c']] })
it('keeps sibling routes, shares exact positions only, and replays every saved edge', () => {
  const start = createTree(p)
  const left = extend(start, p, 'b')!
  const leaf = bookmark(
    mark(write(extend(left, p, 'c')!, { pn: 'P', sg: '9', text: '自分の仮説' }), 'a', '候補'),
  )
  expect(current(redo(undo(leaf)))).toEqual(current(leaf))
  const right = extend(go(leaf, 0), p, 'c')!
  expect(note(right).text).toBe('')
  const before = structuredClone(right)
  expect([...destinations(right, p)]).toEqual([['b', note(leaf)]])
  expect(right).toEqual(before)
  expect(() => destinations(right, new Poset({ nodes: p.nodes, relations: [] }))).toThrow()
  const other = extend(right, p, 'b')!
  expect(other.nodes.length).toBe(5)
  expect(current(other).mask).toBe(current(leaf).mask)
  expect(note(other)).toEqual(note(leaf))
  expect(other.nodes[2]!.star).toBe(true)
  expect(undo(other).cursor).toBe(right.cursor)
  const kept = prune(other, left.cursor)
  expect(kept.nodes).toHaveLength(3)
  expect(note(kept).text).toBe('自分の仮説')
  expect(() => extend(kept, p, 'b')).toThrow()
  expect(() => validateTree(JSON.parse(JSON.stringify(kept)), p)).not.toThrow()
  expect(() => validateTree({ ...kept, cursor: 300 }, p)).toThrow()
  expect(() => validateTree({ ...kept, redo: [0] }, p)).toThrow()
  const broken = structuredClone(kept)
  broken.nodes[1]!.mask = '0'
  expect(() => validateTree(broken, p)).toThrow()
  expect(start.nodes).toHaveLength(1)
  expect(p.all).toBe(15n)
})
it('isolates definitions and does not infer labels from children or poison', () => {
  const poison = new Poset({ nodes: p.nodes, relations: [], poison: ['a'] })
  expect(extend(createTree(poison), poison, 'a')).toBeNull()
  expect(() => extend(createTree(p), poison, 'b')).toThrow()
  const leaf = write(extend(createTree(p), p, 'a')!, { pn: 'P', sg: '7' })
  expect(note(undo(leaf)).pn).toBe('')
  expect(note(undo(leaf)).sg).toBe('')
})

it('keeps the full tree and equal-sized piles apart, rejecting swapped or nested saves', () => {
  const b = { nodes: ['a', 'b'], relations: [], piles: [['a'], ['b']] }
  const game = new Poset(b)
  const left = write(createTree(new Poset(pileBoard(b, 1))), { sg: '8' })
  const t = { ...createTree(game), piles: { active: 1, trees: { 1: left } } }
  expect(note(t).sg).toBe('')
  expect(() => validateTree(t, game, b)).not.toThrow()
  expect(() => validateTree(t, game)).toThrow()
  expect(() => validateTree({ ...t, piles: { active: 2, trees: { 2: left } } }, game, b)).toThrow()
  expect(() =>
    validateTree({ ...t, piles: { active: 1, trees: { 1: { ...left, piles: t.piles } } } }, game, b),
  ).toThrow()
  expect(() => pileBoard({ ...b, relations: [['a', 'b']] }, 1)).toThrow()
})
