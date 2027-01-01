import { chomp, divisor, sum } from './boards'
import type { Board, Question } from './types'

export interface Challenge extends Question {
  version: number
  title: string
  theme: string
  reason: string
  rectangle?: string
  related?: string
}
const chocolate = '選んだマスと右・下・右下を取ります。左上の毒を取ると負け。'
function puzzle(
  id: string,
  title: string,
  theme: string,
  reason: string,
  level: number,
  game: Question['game'],
  format: Question['format'],
  board: Board,
  rule: string,
): Challenge {
  return {
    id,
    version: 1,
    level,
    game,
    format,
    title,
    theme,
    reason,
    rule,
    seed: 0,
    generator: 'fixed-v1',
    parameter: '',
    variants: [{ value: '', board }],
  }
}
export const catalog: Challenge[] = []
for (const [h, w, level] of [
  [2, 3, 1],
  [4, 4, 2],
  [3, 5, 3],
  [4, 6, 4],
  [5, 7, 5],
  [6, 6, 2],
] as const) {
  const size = h + '×' + w
  const theme = h === 2 ? '2行の定石' : h === w ? '対称性' : '長方形の探索'
  const reason =
    h === 2
      ? '上下の長さの差に注目する導入。'
      : h === w
        ? '対称な応手を考え、サイズを変えて確かめる。'
        : '正方形・2行の手筋だけでは直接決まらない形を比較する。'
  for (const f of ['best', 'all'] as const)
    catalog.push({
      ...puzzle(
        'rect-' + h + 'x' + w + '-' + f,
        size,
        theme,
        reason,
        level,
        'chomp',
        f,
        chomp(Array(h).fill(w)),
        chocolate,
      ),
      rectangle: size,
    })
}
for (const [id, rows, related, format, level, theme, reason] of [
  ['step-a', [5, 3, 3, 2], '4×6', 'judge', 4, '一手の差', '下段だけ異なる姉妹局面と読み比べる。'],
  ['step-b', [5, 3, 3, 1], '4×6', 'judge', 4, '一手の差', '末端の一マスの有無と応手を比較する。'],
  [
    'stairs',
    [6, 4, 3, 3, 2, 1],
    '6×6',
    'all',
    5,
    '定石の複合',
    '一列目の切り方と中央の切り方を比較する。',
  ],
  ['deep', [7, 5, 3, 2], '5×7', 'all', 5, '多段形', '段差をまたぐ手と端を削る手を網羅する。'],
  [
    'fork',
    [6, 5, 2, 2, 1],
    '5×7',
    'all',
    5,
    '定石の複合',
    '異なる方向から既知の形へ帰着できるか検討する。',
  ],
  ['mirror', [5, 4, 3, 2, 1], '6×6', 'all', 4, '対称性', '対角線上と対角線外を区別して列挙する。'],
] as const)
  catalog.push({
    ...puzzle(
      id,
      '段形 ' + rows.join('・'),
      theme,
      reason,
      level,
      'chomp',
      format,
      chomp([...rows]),
      chocolate,
    ),
    related,
  })
const chain = (n: number): Board => {
  const nodes = Array.from({ length: n }, (_, i) => String(i + 1))
  return { nodes, relations: nodes.slice(1).map((x, i) => [nodes[i]!, x]) }
}
catalog.push(
  puzzle(
    'nim-pairs',
    '対のある五山',
    '直和',
    '等しい山が複数あるときに各山の着手を区別する。',
    3,
    'nim',
    'all',
    sum([3, 2, 2, 3, 1].map(chain)),
    '1つの山の選んだ石と上の石を取ります。',
  ),
  puzzle(
    'multi-five',
    '同じ大きさの二山',
    '直和',
    '同数の駒でも分岐した山と鎖で値が変わるかを調べる。',
    4,
    'multi',
    'piles',
    sum([
      {
        nodes: [...'ABCDE'],
        relations: [
          ['A', 'B'],
          ['A', 'C'],
          ['A', 'E'],
          ['C', 'D'],
        ],
      },
      chain(5),
    ]),
    '1つの山で選んだ駒とその上を取ります。',
  ),
  puzzle(
    'root-merge',
    '合流と鎖',
    '独立成分',
    '共有する上の駒を二重に数えずに分解する。',
    4,
    'general',
    'all',
    {
      nodes: [...'ABCDEFGR'],
      poison: ['R'],
      relations: [
        ['A', 'C'],
        ['B', 'C'],
        ['D', 'E'],
        ['E', 'F'],
        ['A', 'G'],
        ['R', 'A'],
        ['R', 'B'],
        ['R', 'D'],
      ],
    },
    '駒とその上を取ります。毒 R を取ると負け。',
  ),
  puzzle(
    'd72',
    '72の途中局面',
    '順序イデアル',
    '倍数を取り除いた後の素因数の関係を追う。',
    4,
    'divisor',
    'best',
    { ...divisor(['1', '2', '3', '4', '6', '8', '9', '12', '18', '24']), dividend: 72 },
    '数とその倍数を取ります。毒の1を取ると負け。',
  ),
)

export const archived = (q: Challenge) => !!q.rectangle && q.format === 'best'
const diamond: Board = {
  nodes: [...'ABCD'],
  relations: [
    ['A', 'B'],
    ['A', 'C'],
    ['B', 'D'],
    ['C', 'D'],
  ],
}
const fan: Board = {
  nodes: [...'XYZW'],
  relations: [
    ['X', 'Z'],
    ['Y', 'Z'],
    ['Y', 'W'],
  ],
}
const forked: Board = {
  nodes: [...'ABC'],
  relations: [
    ['A', 'B'],
    ['A', 'C'],
  ],
}
const onePile = '1つの山で選んだ駒とその上を取ります。'
const multiples = '数とその倍数を取ります。毒の1を取ると負け。'
const fill = [1, 2, 3].map((n) => ({ value: String(n), board: chomp([5, 3, 3, n]) }))
catalog.push(
  {
    ...puzzle(
      'rect-3x6-all',
      '3×6',
      '長方形の探索',
      '3×5から幅を一つ増やした時の応手の違いを調べる。',
      4,
      'chomp',
      'all',
      chomp([6, 6, 6]),
      chocolate,
    ),
    rectangle: '3×6',
  },
  {
    ...puzzle(
      'notch',
      '奥行きの違う段形',
      '安全部分の値',
      '上側と下側から同じ形へ戻せるかを調べる。',
      5,
      'chomp',
      'sg',
      chomp([5, 4, 2, 1]),
      chocolate + ' 安全部分の値を答えます。',
    ),
    related: '4×6',
  },
  {
    ...puzzle(
      'finish-step',
      '段形の復元',
      '一手の差',
      '末端の長さを変えて姉妹局面の勝敗を調べる。',
      4,
      'chomp',
      'completion',
      fill[0]!.board,
      chocolate,
    ),
    variants: fill,
    parameter: '4行目の長さ',
    related: '4×6',
  },
  puzzle(
    'root-twins',
    '根の上の二つの形',
    '独立成分',
    '共通の毒を残したまま、菱形と分岐の値を比較する。',
    4,
    'general',
    'sg',
    {
      nodes: [...'RABCDXYZW'],
      relations: [...diamond.relations, ...fan.relations, ['R', 'A'], ['R', 'X'], ['R', 'Y']],
      poison: ['R'],
    },
    '駒とその上を取ります。毒 R を除く安全部分の値を答えます。',
  ),
  puzzle(
    'bridge',
    '交差する合流',
    '一般の半順序',
    '独立に見える枝の間にある比較関係の影響を追う。',
    5,
    'general',
    'all',
    {
      nodes: [...'ABCDEFGHIJ'],
      relations: [
        ['A', 'D'],
        ['B', 'D'],
        ['B', 'E'],
        ['C', 'F'],
        ['D', 'G'],
        ['E', 'G'],
        ['E', 'H'],
        ['F', 'H'],
        ['H', 'I'],
        ['G', 'J'],
        ['F', 'J'],
      ],
    },
    '駒とその上を取ります。',
  ),
  puzzle(
    'multi-shapes',
    '同数の三山',
    '直和',
    '鎖・菱形・合流を持つ山の値を組み合わせる。',
    5,
    'multi',
    'sum',
    sum([chain(4), diamond, fan]),
    onePile,
  ),
  puzzle(
    'multi-opposite',
    '上下の違い',
    '直和',
    '関係の向きを逆にして取り方の変化を比較する。',
    4,
    'multi',
    'piles',
    sum([forked, { ...forked, relations: forked.relations.map(([x, y]) => [y, x]) }, chain(3)]),
    onePile,
  ),
  puzzle(
    'nim-bits',
    '異なる四山',
    '桁ごとの比較',
    '同じ大きさの対を作れない局面で各桁に注目する。',
    3,
    'nim',
    'all',
    sum([1, 2, 4, 7].map(chain)),
    onePile,
  ),
  puzzle(
    'nim-overlap',
    '重なる桁',
    '桁ごとの比較',
    '複数の桁で上位ビットが重なる場合を整理する。',
    3,
    'nim',
    'sum',
    sum([5, 3, 2, 2].map(chain)),
    onePile,
  ),
  puzzle(
    'd120',
    '120の途中局面',
    '順序イデアル',
    '異なる三つの上方集合を取り除いた効果を調べる。',
    5,
    'divisor',
    'all',
    { ...divisor(['1', '2', '3', '4', '5', '6', '8', '10', '12', '15', '20', '30']), dividend: 120 },
    multiples,
  ),
  puzzle(
    'd90',
    '90の初期局面',
    '素因数の交換',
    '指数の等しい素因数の交換による応手の関係を追う。',
    5,
    'divisor',
    'sg',
    { ...divisor(['1', '2', '3', '5', '6', '9', '10', '15', '18', '30', '45', '90']), dividend: 90 },
    multiples + ' 安全部分の値を答えます。',
  ),
)
