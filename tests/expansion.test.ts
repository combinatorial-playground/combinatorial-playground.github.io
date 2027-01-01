import { it, expect } from 'vitest'
import { reference } from '../src/analysis/reference'
import { Poset } from '../src/core/poset'
import { candidates, matches, valid } from '../src/puzzle/answers'
import { branches, divisors, seeded } from '../src/puzzle/boards'
import { components, rootFeatures } from '../src/puzzle/classification'
import { generate, verify } from '../src/puzzle/generator'
import { defaults, games, type RequestSpec } from '../src/puzzle/types'
const spec: RequestSpec = {
  seed: 92,
  level: 1,
  game: 'nim',
  format: 'all',
  mode: 'Rush',
  weights: defaults.weights.Mental,
  recent: [],
}

it('requires exact sets, including explicit empty sets, without duplicate or mixed picks', () => {
  const q = generate(spec).question
  const [a, b, c] = q.variants[0]!.board.nodes
  for (const [input, ok] of [
    [[b, a], true],
    [[a, c], false],
    [[a], false],
    [[a, a], false],
    [[a, b, c], false],
  ] as const)
    expect(matches(q, JSON.stringify(input), [a!, b!])).toBe(ok)
  expect(matches(q, '[]', [])).toBe(true)
  expect(matches(q, '', [])).toBe(false)
  const seen = new Set()
  for (let i = 0; i < 20; i++) {
    const req = { ...spec, seed: i * 17487 }
    seen.add(generate(req).solution.answers.length > 0)
    expect(generate({ ...req, onlyN: true }).solution.answers.length).toBeGreaterThan(0)
  }
  expect(seen.size).toBe(2)
})
for (const game of games)
  it('checks new formats against raw-edge reference: ' + game, () => {
    for (const format of candidates(game, true).filter((f) => f !== 'judge' && f !== 'best')) {
      expect(candidates(game, false).includes(format)).toBe(format !== 'piles')
      const { question: q, solution } = generate({ ...spec, format, game })
      const board = q.variants[0]!.board
      const ref = reference(board)
      expect(verify(q, format, 0)).toBeUndefined()
      if (format === 'all') expect(solution.answers).toEqual(ref.wins)
      else if (format === 'piles') {
        const values = board.piles!.map((ids) => reference(board, ids).sg)
        expect(values.reduce((a, b) => a ^ b, 0)).toBe(ref.sg)
        expect(solution.answers).toEqual(values.map(String))
        expect(matches(q, values.join(','), solution.answers)).toBe(true)
        expect(matches(q, values.slice(1).join(','), solution.answers)).toBe(false)
      } else {
        expect(solution.answers).toEqual([String(ref.sg)])
        for (const bad of ['', '-1', '1.5', '2e0', ' 2', 'NaN', '99999999999999999'])
          expect(valid(q, bad)).toBe(false)
      }
    }
  })
it('splits only independent branches after removing poison and verifies XOR', () => {
  for (let kind = 0; kind < 10; kind++)
    for (let i = 0; i < 10; i++) {
      const b = branches(4 + (i % 5), seeded(717 * i), kind)
      const board = {
        nodes: ['R', ...b.nodes],
        poison: ['R'],
        relations: [...b.relations, ...b.nodes.map((x) => ['R', x] as const)],
      }
      const p = new Poset(board)
      expect(p.up(p.bit('R'))).toBe(p.all)
      const parts = components(p, p.all & ~p.fixed)
      if (kind === 0) expect(parts.length).toBeGreaterThan(1)
      if (kind === 1) {
        expect(parts).toHaveLength(2)
        expect(parts[0]).toEqual(expect.arrayContaining(['A', 'B', 'C']))
      }
      if (kind === 2) expect(parts).toHaveLength(1)
      const info = rootFeatures(p, 'R')
      expect(info.components).toBe(parts.length)
      if (kind >= 5 && i % 5 > 0) {
        expect(parts.length).toBeGreaterThanOrEqual(2)
        expect(parts.length).toBeLessThanOrEqual(4)
        expect(info.nontrivial).toBe(parts.length)
        if (kind === 5 || kind === 6) expect(info.nonChains).toBeGreaterThan(0)
      }
      const xor = parts.reduce((g, ids) => g ^ reference(b, ids).sg, 0)
      expect(reference(board).sg).toBe(xor)
      expect(
        verify({ rule: '', parameter: '', variants: [{ board, value: '' }] }, 'sg')?.answers,
      ).toEqual([String(xor)])
    }
})
it('keeps divisor ideals, including non-prefixes, and poison in both stages', () => {
  let nonPrefix = 0
  for (const divisorStage of ['initial', 'middle'] as const)
    for (let seed = 0; seed < 20; seed++) {
      const { question: q, solution } = generate({
        ...spec,
        game: 'divisor',
        divisorStage,
        format: 'sg',
        seed: seed * 737,
      })
      const b = q.variants[0]!.board
      const ids = divisors(b.dividend!)
      expect(b.nodes.includes(String(b.dividend))).toBe(divisorStage === 'initial')
      expect(b.nodes).toContain('1')
      for (const x of b.nodes) for (const d of divisors(Number(x))) expect(b.nodes).toContain(d)
      if (b.nodes.join() !== ids.slice(0, b.nodes.length).join()) nonPrefix++
      if (b.nodes.length <= 12) expect(solution.answers).toEqual([String(reference(b).sg)])
    }
  expect(nonPrefix).toBeGreaterThan(0)
})

it('keeps Chomp Best Move out of both Mixed selectors, with P, unique and multiple wins', () => {
  expect(candidates('chomp', true)).toEqual(['judge', 'all', 'sg'])
  for (const game of games) if (game !== 'chomp') expect(candidates(game, false)).toContain('best')
  const bins = new Set<number>()
  for (let i = 1; i <= 24; i++) {
    const req = { ...spec, level: 3, seed: i * 17313 }
    expect(generate({ ...req, game: 'chomp', format: 'mixed' }).question.format).not.toBe('best')
    expect(generate({ ...req, game: 'mixed', format: 'best' }).question.game).not.toBe('chomp')
    const { solution, question } = generate({ ...req, game: 'chomp', onlyN: true })
    expect(verify(question, 'all')?.wins).toEqual(solution.answers)
    bins.add(Math.min(2, solution.answers.length))
  }
  expect(bins).toEqual(new Set([0, 1, 2]))
})
