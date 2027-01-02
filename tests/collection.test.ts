import { it, expect, vi } from 'vitest'
import { chomp, divisor, sum, seeded, build } from '../src/puzzle/boards'
import { reference } from '../src/analysis/reference'
import { Poset } from '../src/core/poset'
import { identify, orderIso, position, separate } from '../src/puzzle/identify'
import { topics, topicIds } from '../src/puzzle/taxonomy'
import { catalog } from '../src/puzzle/catalog'
import { exercise } from '../src/puzzle/exercise'
import { discover } from '../src/puzzle/collect'
import { verify } from '../src/puzzle/generator'
import { status, emptyBook, register, readBook, saveBook, type Encounter } from '../src/puzzle/book'
import { explainSum, inspect } from '../src/puzzle/review'
import {
  annotate,
  createTree,
  write,
  go,
  extend,
  note,
  destinations,
  validateTree,
} from '../src/puzzle/manual'
const challenge = (id: string) => catalog.find((q) => q.id === id)!
const sample: Encounter = {
  q: challenge('rect-2x3-all'),
  division: 'Mental',
  answer: '["2,3"]',
  assisted: false,
}
it('compares two-row and hook families in both orientations with independent exhaustive play', () => {
  for (let w = 1; w <= 6; w++)
    for (let h = 1; h <= 6; h++) {
      for (const r of [
        [w, ...Array(h - 1).fill(1)],
        ...(w >= h ? [[w, h], Array.from({ length: w }, (_, i) => (i < h ? 2 : 1))] : []),
      ]) {
        const b = chomp(r)
        const id = identify('chomp', b)
        const pn = reference(b).pn
        if (r.length === 2 || r[0] === 2) expect(id.ids.includes('twoP')).toBe(pn === 'P')
        if (id.ids.includes('hook')) expect(id.ids.includes('equalHook')).toBe(pn === 'P')
        if (id.ids.includes('rect')) expect(pn).toBe('N')
      }
    }
  const staircase = identify('chomp', chomp([5, 4, 3, 2, 1]))
  expect(staircase.ids).toContain('steps')
  expect(staircase.ids).not.toContain('otherP')
  expect(identify('chomp', chomp([5, 3, 3, 2])).computed).toContain('otherP')
  expect(() => identify('chomp', { ...chomp([2, 1]), poison: [] })).toThrow()
  expect(() => identify('chomp', chomp([2, 1]), 0)).toThrow()
})
it('retains the whole order and poison, even for matching height, width and degrees', () => {
  // An 8-cycle and two disjoint 4-cycles, oriented from minima to maxima.
  const nodes = [...'ABCDEFGH']
  const cycle = {
    nodes,
    relations: [
      ['A', 'E'],
      ['A', 'F'],
      ['B', 'F'],
      ['B', 'G'],
      ['C', 'G'],
      ['C', 'H'],
      ['D', 'H'],
      ['D', 'E'],
    ] as const,
  }
  const split = {
    nodes,
    relations: [
      ['A', 'E'],
      ['A', 'F'],
      ['B', 'F'],
      ['B', 'E'],
      ['C', 'G'],
      ['C', 'H'],
      ['D', 'H'],
      ['D', 'G'],
    ] as const,
  }
  expect(orderIso(cycle)).not.toEqual(orderIso(split))
  expect(orderIso(cycle)).not.toEqual(orderIso({ ...cycle, poison: ['A'] }))
  const changed = {
    nodes: nodes.map((n) => n + '!'),
    relations: cycle.relations.map(([a, b]) => [a + '!', b + '!'] as const),
  }
  expect(orderIso(cycle)).toBe(orderIso(changed))
  expect(position('general', cycle).exact).not.toBe(position('general', changed).exact)
  expect(orderIso({ nodes, relations: [] })).toMatch(/^labeled:/)
  expect(identify('general', split).ids).toEqual(expect.arrayContaining(['split', 'partial']))
  expect(identify('general', cycle).ids).toContain('merge')
  expect(
    identify('general', {
      nodes: [...'ABCD'],
      relations: [
        ['A', 'B'],
        ['A', 'C'],
        ['B', 'D'],
        ['C', 'D'],
      ],
    }).ids,
  ).toContain('diamond')
})
it('merges transposes and permuted sums, never an incompatible order', () => {
  const x = position('chomp', chomp([4, 2]))
  const y = position('chomp', chomp([2, 2, 1, 1]))
  expect(x.iso).toBe(y.iso)
  expect(x.exact).not.toBe(y.exact)
  for (const game of ['multi', 'nim'] as const) {
    const b = challenge(game === 'multi' ? 'multi-opposite' : 'nim-overlap').variants[0]!.board
    const flipped = sum(separate(b).reverse())
    expect(position(game, b).iso).toBe(position(game, flipped).iso)
    expect(position(game, b).exact).not.toBe(position(game, flipped).exact)
  }
  expect(() => position('nim', challenge('multi-opposite').variants[0]!.board)).toThrow()
  expect(() => identify('divisor', { ...divisor(['1', '4']), dividend: 12 })).toThrow()
  expect(identify('divisor', challenge('d120').variants[0]!.board).ids).toEqual(['space', 'ideal'])
})
it('records discoveries once and retains separate division and format clears without promoting hints', () => {
  const book = emptyBook()
  expect(status(book.pages)).toBe('未発見')
  const add = (patch: Partial<Encounter>) => register(book, discover({ ...sample, ...patch }))
  expect(add({ answer: '[]' })).toHaveLength(1)
  expect(add({ assisted: true })).toHaveLength(0)
  expect(status(book.pages)).toBe('発見済み')
  add({})
  add({ division: 'Analysis' })
  add({ q: { ...sample.q, format: 'judge' }, answer: 'N' })
  add({})
  expect(status(book.pages)).toBe('攻略済み')
  expect(book.pages).toHaveLength(1)
  expect(book.pages[0]!.clears.map((e) => [e.division, e.format])).toEqual([
    ['Mental', 'all'],
    ['Analysis', 'all'],
    ['Mental', 'judge'],
  ])
  const multi = discover({ ...sample, q: challenge('multi-shapes'), answer: '7' })
  expect(multi.map((x) => x.event.result)).toEqual(['自力正解', '発見', '発見', '発見'])
  expect(multi[1]!.game).toBe('general')
  expect(
    discover({ ...sample, q: challenge('multi-opposite'), answer: '1,2,3' }).every(
      (x) => x.event.result === '自力正解',
    ),
  ).toBe(true)
})
it('round trips bounded storage, rejecting corrupt and incompatible books', () => {
  let raw: string | null = null
  vi.stubGlobal('localStorage', {
    getItem: () => raw,
    setItem: (_: string, v: string) => {
      raw = v
    },
  })
  try {
    const b = readBook()
    for (let i = 0; i < 30; i++) register(b, discover(sample))
    saveBook(b)
    expect(readBook()).toEqual(b)
    expect(b.pages[0]!.events).toHaveLength(20)
    for (const bad of [
      '{bad',
      JSON.stringify({ ...b, normalization: 20 }),
      JSON.stringify({ ...b, definitions: 100 }),
      JSON.stringify({ ...b, pages: [...b.pages, ...b.pages] }),
    ]) {
      raw = bad
      expect(readBook).toThrow()
      expect(raw).toBe(bad)
    }
  } finally {
    vi.unstubAllGlobals()
  }
})
it('requires fresh certified exercises and rejects exhaustion or topic mismatch', () => {
  const source = discover(sample)[0]!
  const replay = exercise({ source, exclude: [] }, 7)
  expect(replay.solution.answers).toEqual(['2,3'])
  for (const topic of ['twoP', 'equalHook', 'rect', 'steps', 'double'] as const) {
    const next = exercise({ source, topic, exclude: [] }, 7)
    const description = identify('chomp', next.question.variants[0]!.board)
    expect(description.iso).not.toBe(source.iso)
    expect(description.ids).toContain(topic)
    expect(next.solution.answers).toEqual(verify(next.question, next.question.format)?.answers)
  }
  expect(() => exercise({ source, topic: 'rect', exclude: [] }, 5, 0)).toThrow()
  expect(() => exercise({ source, topic: 'equal', exclude: [] }, 5)).toThrow()
  expect(topicIds.every((k) => topics[k].explanation.length > 0)).toBe(true)
})
it('recomputes each subgame, options, mex and XOR against the raw reference', () => {
  const q = challenge('multi-shapes')
  for (let seed = 1; seed <= 12; seed++) {
    const b =
      seed === 1 ? q.variants[0]!.board : build('multi', 3, false, seeded(seed * 937)).variants[0]!.board
    const detail = explainSum(b)!
    expect(detail.xor).toBe(reference(b).sg)
    for (const h of detail.heaps) {
      expect(h.sg).toBe(reference(h.board).sg)
      expect(h.values).not.toContain(h.sg)
      for (let i = 0; i < h.sg; i++) expect(h.values).toContain(i)
      for (const o of h.options) {
        if (o.kind !== 'safe') throw Error()
        const p = new Poset(h.board)
        expect(o.sg).toBe(reference(h.board, p.ids(p.all & ~p.up(p.bit(o.id)))).sg)
      }
    }
  }
  const b = q.variants[0]!.board,
    p = new Poset(b)
  expect(inspect({ question: q, index: 0, remaining: p.all })?.sum?.heaps.map((h) => h.sg)).toEqual([
    4, 3, 0,
  ])
  expect(explainSum(b, 0)).toBeNull()
})
it('can generate and certify a fresh example for each listed topic and stops on exhaustion', () => {
  const examples = catalog.flatMap((q) => discover({ ...sample, q, answer: null }))
  for (const topic of topicIds) {
    const source = examples.find((x) => x.game === topics[topic].game)!
    const result = exercise({ source, topic, exclude: [] }, 17313)
    const q = result.question
    const check = identify(q.game, q.variants[0]!.board)
    expect(check.ids).toContain(topic)
    expect(check.iso).not.toBe(source.iso)
    expect(verify(q, q.format)?.answers).toEqual(result.solution.answers)
  }
  const source = examples.find((x) => x.ids.includes('diamond'))!
  const other = exercise({ source, topic: 'diamond', exclude: [] }, 5).question
  const iso = position('general', other.variants[0]!.board).iso
  expect(() => exercise({ source, topic: 'diamond', exclude: [iso] }, 4, 12)).toThrow()
})
it('writes only a child mask and recovers it by a different path, preserving text and SG on erase', () => {
  const p = new Poset({ nodes: ['a', 'b', 'c'], relations: [], poison: ['c'] })
  const left = extend(createTree(p), p, 'a')!
  const saved = annotate(left, p, 'b', 'N')
  expect(saved.nodes).toBe(left.nodes)
  expect(destinations(saved, p).get('b')?.pn).toBe('N')
  expect(note(saved).pn).toBe('')
  validateTree(JSON.parse(JSON.stringify(saved)), p)
  const right = extend(go(saved, 0), p, 'b')!
  const child = extend(right, p, 'a')!
  expect(note(child).pn).toBe('N')
  const memo = write(child, { text: 'abc', sg: '0' })
  const erased = annotate(go(memo, left.cursor), p, 'b', '')
  expect(note(go(erased, child.cursor))).toMatchObject({ pn: '', sg: '0', text: 'abc' })
  expect(annotate(erased, p, 'c', 'P')).toBe(erased)
})
