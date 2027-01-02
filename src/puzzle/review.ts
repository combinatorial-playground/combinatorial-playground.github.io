import { Poset } from '../core/poset'
import { analyze } from '../analysis/solver'
import { verify } from './generator'
import { classify } from './classification'
import { pileBoard } from './manual'
import type { Board, Question } from './types'

export interface ReviewRequest {
  question: Question
  index: number
  remaining: bigint
}

export function explainSum(board: Board, limit = 100000) {
  const whole = new Poset(board)
  if (!board.piles || whole.mask(board.piles.flat()) !== whole.all) return null
  const heaps = []
  for (let i = 1; i <= board.piles.length; i++) {
    const part = pileBoard(board, i),
      p = new Poset(part)
    const result = analyze(p, p.all, limit)
    if (result.status !== 'complete') return null
    const values = [...new Set(result.options.flatMap((o) => (o.kind === 'safe' ? [o.sg] : [])))].sort(
      (a, b) => a - b,
    )
    heaps.push({ board: part, sg: result.sg, options: result.options, values })
  }
  return { heaps, xor: heaps.reduce((a, h) => a ^ h.sg, 0) }
}

// Only run in the post-game worker. Never trust a saved solution.
export function inspect({ question: q, index, remaining }: ReviewRequest) {
  const original = verify(q, q.format, 100000)
  if (!original) return null
  const board = q.variants[index]!.board
  const order = new Poset(board)
  const current = analyze(order, remaining)
  if (current.status !== 'complete') return null
  const profile = classify(q.game, board, remaining === order.all ? current.wins : [])
  const sum =
    q.game === 'multi' && remaining === order.all && (q.format === 'sum' || q.format === 'piles')
      ? explainSum(board)
      : null
  if (sum && sum.xor !== current.sg) return null
  return { answers: original.answers, current, profile, sum }
}
export type Inspection = NonNullable<ReturnType<typeof inspect>>
