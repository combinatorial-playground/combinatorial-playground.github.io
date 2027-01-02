import { useMemo, useRef, useState } from 'react'
import { Poset } from '../core/poset'
import type { Board as Shape, Game } from '../puzzle/types'
import {
  annotate,
  createTree,
  pileBoard,
  destinations,
  current,
  note,
  write,
  mark,
  go,
  extend,
  undo,
  redo,
  bookmark,
  prune,
  type Tree,
  type Note,
} from '../puzzle/manual'
import { Board, pretty } from './Board'

type WorkspaceProps = {
  board: Shape
  game: Game
  p: Poset
  tree: Tree
  set: (next: Tree) => void
  leave: () => void
  onMove?: () => void
  removed?: import('./Board').RemovedDisplay
}
export function Workspace(props: WorkspaceProps & { individual: boolean }) {
  const { tree, board, set, individual } = props
  const [badges, show] = useState(true)
  const index = tree.piles?.active ?? 0,
    trees = tree.piles?.trees ?? {}
  function switchPile(active: number) {
    const updated = { ...trees }
    if (active && !updated[active]) updated[active] = createTree(new Poset(pileBoard(board, active)))
    set({ ...tree, piles: { active, trees: updated } })
  }
  const single = useMemo(() => {
    if (!index) return null
    const shape = pileBoard(board, index)
    return { board: shape, p: new Poset(shape) }
  }, [board, index])
  return (
    <>
      {individual && board.piles && (
        <div className="pileSelect">
          <select
            aria-label="解析対象"
            value={index}
            onChange={(e) => switchPile(Number(e.target.value))}
          >
            <option value={0}>直和全体</option>
            {board.piles.map((_, i) => (
              <option key={i} value={i + 1}>
                山{i + 1}
              </option>
            ))}
          </select>
          <span>
            自分の初期SG{' '}
            {board.piles
              .map((_, i) => {
                const part = trees[i + 1]
                return '山' + (i + 1) + ' ' + (part?.notes[part.nodes[0]!.mask]?.sg || '—')
              })
              .join(' / ')}
          </span>
        </div>
      )}
      <Pane
        {...props}
        key={index}
        {...(single
          ? {
              ...single,
              tree: trees[index]!,
              set: (next: Tree) =>
                set({ ...tree, piles: { active: index, trees: { ...trees, [index]: next } } }),
            }
          : {})}
        badges={badges}
        show={show}
      />
    </>
  )
}

function Pane({
  badges,
  show,
  board,
  game,
  p,
  tree: t,
  set,
  leave,
  onMove,
  removed,
}: WorkspaceProps & {
  badges: boolean
  show: (visible: boolean) => void
}) {
  const records = useMemo(() => destinations(t, p), [t, p])
  const [selected, select] = useState('')
  const [error, warn] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const n = current(t),
    memo = note(t)
  const same = t.nodes.filter((x) => x.mask === n.mask && x.id !== n.id)
  function jump(tree: Tree) {
    set(tree)
    select('')
    warn('')
  }
  function record(id: string, action: Note['pn'] | 'mark') {
    warn('')
    try {
      if (id && p.fixed & p.bit(id)) return
      if (action === 'mark') {
        if (id) set(mark(t, id, memo.marks[id] ? null : '目印'))
      } else set(id ? annotate(t, p, id, action) : write(t, { pn: action }))
    } catch (e) {
      warn(String(e))
    }
  }
  function play() {
    try {
      const next = extend(t, p, selected)
      if (next) jump(next)
      else warn('毒を取ったので負けです')
      onMove?.()
    } catch (err) {
      warn(String(err))
    }
  }
  const choose = (id: string) => {
    warn('')
    select(selected === id ? '' : id)
  }
  const children = new Map<number, typeof t.nodes>()
  for (const node of t.nodes)
    if (node.parent !== null) {
      if (!children.has(node.parent)) children.set(node.parent, [])
      children.get(node.parent)!.push(node)
    }
  function branch(node: typeof n, depth: number): React.ReactNode {
    return (
      <div key={node.id}>
        <button
          style={{ marginLeft: Math.min(depth, 8) * 12 }}
          aria-pressed={node.id === t.cursor}
          onClick={() => jump(go(t, node.id))}
        >
          {node.star ? '★ ' : ''}#{node.id}　
          {node.parent === null ? '初期局面' : '↳ ' + pretty(game, node.move)}
        </button>
        {children.get(node.id)?.map((x) => branch(x, depth + 1))}
      </div>
    )
  }
  return (
    <>
      <Board
        board={board}
        game={game}
        poset={p}
        removed={removed}
        remaining={BigInt(n.mask)}
        selected={selected}
        marks={Object.keys(memo.marks)}
        symbols={memo.marks}
        onRecord={record}
        destinations={records}
        badges={badges}
        select={choose}
      />
      <div className="trial">
        <div className="actions quick">
          {(['P', 'N', ''] as const).map((pn) => (
            <button
              key={pn}
              aria-label={'手動' + (pn || '未判定')}
              aria-pressed={memo.pn === pn}
              onClick={() => set(write(t, { pn }))}
            >
              {pn || '未判定'}
            </button>
          ))}
          <button aria-pressed={badges} onClick={() => show(!badges)}>
            遷移先ラベル
          </button>
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <div className="memoLine">
            仮想 #{n.id}　{same.length > 0 ? '同一局面 #' + same[0]!.id + '　' : ''}自分の記録　
            {memo.pn || '未判定'} {memo.sg && 'SG ' + memo.sg} {memo.text}
          </div>
        )}
        <div className="actions">
          <button disabled={!selected} onClick={play}>
            仮に取る
          </button>
          <button
            disabled={!selected}
            onClick={() => set(mark(t, selected, memo.marks[selected] ? null : '目印'))}
          >
            目印
          </button>
          <button disabled={!t.cursor && !error} onClick={() => jump(error ? t : undo(t))}>
            戻す
          </button>
          <button onClick={() => jump(go(t, 0))}>リセット</button>
          <button onClick={() => dialog.current?.showModal()}>探索木</button>
        </div>
        <button className="link" onClick={leave}>
          元の盤面に戻って解答
        </button>
      </div>
      <dialog className="manual" ref={dialog}>
        <div className="dialogTop">
          <strong>探索木 ・ 仮想 #{n.id}</strong>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </div>
        <p>自分の記録のみ。印や値の正誤は判定しません。</p>
        {selected && (p.bit(selected) & p.fixed) === 0n && (
          <div className="actions">
            <strong>{pretty(game, selected)} の遷移先</strong>
            {(['P', 'N', ''] as const).map((pn) => (
              <button
                key={pn}
                aria-pressed={(records.get(selected)?.pn ?? '') === pn}
                onClick={() => record(selected, pn)}
              >
                {pn || '判定を消去'}
              </button>
            ))}
          </div>
        )}
        <div className="actions">
          <button disabled={!t.cursor} onClick={() => jump(undo(t))}>
            一手戻す
          </button>
          <button disabled={!t.redo.length} onClick={() => jump(redo(t))}>
            やり直す
          </button>
          <button onClick={() => set(bookmark(t))} aria-pressed={n.star}>
            ★ ブックマーク
          </button>
        </div>
        <div className="actions">
          {(['候補', '除外', '目印', null] as const).map((m) => (
            <button
              key={m ?? 'clear'}
              disabled={!selected}
              aria-pressed={!!m && memo.marks[selected] === m}
              onClick={() => set(mark(t, selected, m))}
            >
              {m === '目印' ? '★ その他' : (m ?? '印を解除')}
            </button>
          ))}
        </div>
        <small>
          {selected ? pretty(game, selected) + ' の印' : '印を付ける駒を仮想盤面で選択してください'}
        </small>
        <div className="actions">
          <label>
            自分の判定{' '}
            <select
              value={memo.pn}
              onChange={(e) => set(write(t, { pn: e.target.value as Note['pn'] }))}
            >
              <option value="">未判定</option>
              <option>P</option>
              <option>N</option>
            </select>
          </label>
          <label>
            自分のSG{' '}
            <input
              inputMode="numeric"
              maxLength={4}
              value={memo.sg}
              onChange={(e) => {
                if (/^\d*$/.test(e.target.value)) set(write(t, { sg: e.target.value }))
              }}
            />
          </label>
        </div>
        <label>
          自由メモ
          <textarea
            rows={2}
            maxLength={2000}
            value={memo.text}
            onChange={(e) => set(write(t, { text: e.target.value }))}
          />
        </label>
        <div className="actions">
          {t.nodes
            .filter((x) => x.star)
            .map((x) => (
              <button key={x.id} onClick={() => jump(go(t, x.id))}>
                ★ #{x.id}
              </button>
            ))}
        </div>
        <div className="branches">{branch(t.nodes[0]!, 0)}</div>
        <button
          disabled={!t.cursor}
          onClick={() => {
            if (confirm('この局面と下の分岐をすべて削除しますか？')) jump(prune(t, n.id))
          }}
        >
          この分岐を削除
        </button>
      </dialog>
    </>
  )
}
