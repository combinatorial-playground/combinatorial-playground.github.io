import { build, chomp, seeded, sum, branches, divisor, divisors } from './boards'
import { identify } from './identify'
import { topics, type Topic } from './taxonomy'
import { question, type Drill } from './book'
import { verify } from './generator'
import type { Board, Question } from './types'

function chain(n: number): Board {
  const nodes = Array.from({ length: n }, (_, i) => String(i + 1))
  return { nodes, relations: nodes.slice(1).map((x, i) => [nodes[i]!, x]) }
}
// Use constructors with explicit hypotheses where possible. Still verify
// membership and the entire solution before returning a candidate.
function construct(id: Topic, i: number): Board | undefined {
  const n = (i % 6) + 2
  switch (id) {
    case 'twoP':
      return chomp([n + 1, n])
    case 'equalHook':
      return chomp([n, ...Array(n - 1).fill(1)])
    case 'line':
      return chomp([n])
    case 'double':
      return chomp([n + 1, 1 + (i % 3)])
    case 'hook':
      return chomp([n, 1, 1, 1])
    case 'rect':
      return chomp(Array(2 + (i % 3)).fill(n))
    case 'equal':
      return sum([chain(n), chain(n)])
    case 'zero':
      return sum([n, 1, n ^ 1].map(chain))
    case 'chain':
      return chain(n)
    case 'anti':
      return { ...chain(n), relations: [] }
    case 'diamond':
      return {
        nodes: [...'ABCD'],
        relations: [
          ['A', 'B'],
          ['A', 'C'],
          ['B', 'D'],
          ['C', 'D'],
        ],
        poison: i % 2 ? ['A'] : [],
      }
    case 'copies':
    case 'cancel': {
      const part = branches(n, seeded(i + 1), 4)
      return sum([part, part])
    }
    case 'chains':
      return sum([chain(n), chain(n - 1)])
    case 'power': {
      const dividend = 2 ** n
      return { ...divisor(divisors(dividend)), dividend }
    }
  }
}
export function exercise({ source, exclude, topic }: Drill, seed: number, budget = 80) {
  const game = source.game
  const random = seeded(seed)
  const known = new Set([...exclude, source.iso])
  for (let i = 0; i < budget; i++) {
    const q: Question = question(source)
    q.id = 'practice-' + q.format + '-' + seed
    q.seed = seed
    if (topic) {
      if (topics[topic].game !== game) break
      const shape = build(game, 1 + random(5), false, random, {
        structure: i % 2 ? 'Rooted' : 'Random',
        rootPoison: true,
        divisorStage: topic === 'ideal' ? 'middle' : topic === 'initial' ? 'initial' : 'mixed',
      })
      const board = (i < 12 ? construct(topic, i + seed) : undefined) ?? shape.variants[0]!.board
      q.id = 'practice-' + seed + '-' + i
      q.variants = [{ board, value: '' }]
      q.rule = shape.rule
      q.format = game === 'multi' ? 'piles' : game === 'nim' && topic !== 'several' ? 'sum' : 'all'
    }
    const exact = verify(q, q.format, 100000)
    if (!exact) {
      if (!topic) throw Error('保存局面の正解を確認できませんでした。')
      continue
    }
    const id = identify(game, q.variants[0]!.board, 100000)
    if (!topic && id.iso !== source.iso) throw Error('保存局面の識別情報が一致しません。')
    if (topic && (known.has(id.iso) || !id.ids.includes(topic))) continue
    return {
      question: q,
      solution: { answers: exact.answers, features: exact.features, estimate: q.level, attempts: i + 1 },
    }
  }
  throw Error('条件に合う新しい検証済み局面を用意できませんでした。')
}
