import { identify, separate } from './identify'
import { type Discovery, type Encounter } from './book'
import { verify } from './generator'
import { matches } from './answers'
import type { Game, Board, Format } from './types'

// Recompute the result even when a log contains an answer list or a score.
export function discover({ q, division, answer, assisted }: Encounter, at = Date.now()) {
  const solution = verify(q, q.format, 100000)
  if (!solution) throw Error('未判定')
  const correct = answer !== null && matches(q, answer, solution.answers)
  const board = (q.variants.find((v) => v.value === answer) ?? q.variants[0]!).board
  const batch: Discovery[] = []
  function add(game: Game, b: Board, format: Format, rule: string, part = false) {
    if (!b.nodes.length) return
    const { iso, ids } = identify(game, b, 100000)
    if (batch.some((x) => x.iso === iso)) return
    const earned = !part || q.format === 'piles'
    batch.push({
      iso,
      game,
      ids,
      rule,
      board: b,
      format,
      origin: q.id,
      event: {
        at,
        questionId: q.id,
        division,
        format: part ? 'sg' : q.format,
        result: assisted
          ? '解答参照'
          : !earned || answer === null
            ? '発見'
            : correct
              ? '自力正解'
              : '誤答',
      },
    })
  }
  // A completion is encountered at the submitted length. Drill that concrete board.
  add(q.game, board, q.format === 'completion' ? 'judge' : q.format, q.rule)
  if (q.game === 'multi')
    for (const heap of separate(board)) add('general', heap, 'sg', '山の駒とその上を取ります。', true)
  return batch
}
