import { useEffect, useState, useLayoutEffect } from 'react'
import { BookOpen, ArrowLeft, RotateCcw, Shuffle } from 'lucide-react'
import { games, type Setup, type Division, type Game } from '../puzzle/types'
import { readBook, saveBook, question, status, type Drill, type Page } from '../puzzle/book'
import { topics, topicIds, type Topic } from '../puzzle/taxonomy'
import { prepare, type Ready } from '../puzzle/client'
import { start, type Entry } from '../puzzle/session'
import { label } from './labels'
import { Thumbnail } from './Board'
import { Review } from './Review'
import { Round } from './Play'
import { Discoveries, type useDiscoveries } from './Discoveries'
import './collection.css'

type Updates = ReturnType<typeof useDiscoveries>
type Props = { setup: Setup; discoveries: Updates }
const date = (at: number) => new Date(at).toLocaleDateString('ja-JP')
function sampleEntry(x: Page): Entry {
  return {
    question: question(x),
    result: 'skip',
    answer: null,
    elapsed: 0,
    delta: 0,
    hints: 0,
    changes: 0,
    trials: 0,
    wait: 0,
  }
}

function Practice({ setup, drill, back, discoveries }: Props & { drill: Drill; back: () => void }) {
  const [session] = useState(() =>
    start({ ...setup, mode: 'Practice', game: drill.source.game, instant: false }, 'collection'),
  )
  const [ready, show] = useState<Ready>()
  const [error, fail] = useState('')
  const [entry, finish] = useState<Entry>()
  useEffect(() => {
    const controller = new AbortController()
    prepare(
      {
        seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
        level: 3,
        game: drill.source.game,
        format: drill.source.format,
        mode: 'Practice',
        recent: [],
        weights: setup.balance.weights[setup.division],
        drill,
      },
      controller.signal,
    )
      .then((item) => {
        if (!controller.signal.aborted) show(item)
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(String(e))
      })
    return () => controller.abort()
  }, [drill, setup.balance, setup.division])
  if (entry)
    return (
      <>
        <h2>
          図鑑の練習 ・{' '}
          {entry.result === 'correct' ? '正解' : entry.result === 'wrong' ? '不正解' : 'スキップ'}
        </h2>
        <Discoveries {...discoveries} />
        <Review entry={entry} back={back} />
      </>
    )
  if (!ready || error)
    return (
      <section className="panel">
        <p role="status">{error || '局面を厳密に検証しています…'}</p>
        <button onClick={back}>図鑑へ戻る</button>
      </section>
    )
  return (
    <Round
      session={session}
      ready={ready}
      started={performance.now()}
      fail={(e) => fail(String(e))}
      update={(next) => {
        const e = next.entries.at(-1)!
        if (e.result === 'stop') {
          back()
          return
        }
        discoveries.collect([
          {
            q: e.question,
            answer: e.answer,
            division: setup.division,
            assisted: e.hints >= 2 || !!drill.consulted,
          },
        ])
        finish(e)
      }}
    />
  )
}

function Stamp({ pages }: { pages: Page[] }) {
  return (
    <span
      className={'stamp ' + (pages.some((x) => x.clears.length) ? 'gold' : pages.length ? 'green' : '')}
    >
      {status(pages)}
    </span>
  )
}
export function Collection({ setup, discoveries }: Props) {
  const [game, select] = useState<Game>('chomp')
  const [active, open] = useState<Topic | 'other'>()
  const [division, choose] = useState<Division>(setup.division)
  const [review, inspect] = useState<Page>()
  const [drill, play] = useState<Drill>()
  const [notice, say] = useState('')
  const [unlocked, reveal] = useState(false)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [game, active, review, drill])
  if (review) return <Review entry={sampleEntry(review)} back={() => inspect(undefined)} />
  if (drill)
    return (
      <Practice
        setup={{ ...setup, division }}
        discoveries={discoveries}
        drill={drill}
        back={() => play(undefined)}
      />
    )
  if (discoveries.pending) return <p>図鑑を更新中…</p>
  let pages: Page[]
  try {
    pages = readBook().pages
  } catch {
    return <p role="alert">図鑑を読み込めません。既存データは保持されています。</p>
  }
  const group = pages.filter((x) => x.game === game).reverse()
  const entries = (id: Topic | 'other') =>
    group.filter((x) => (id === 'other' ? !x.ids.length : x.ids.includes(id)))
  const ids = topicIds.filter((k) => topics[k].game === game)
  const matches = active ? entries(active) : []
  const definition = active && active !== 'other' ? topics[active] : null
  const discovered = ids.filter((k) => entries(k).length).length
  function exercise(x: Page, topic?: Topic) {
    discoveries.clear()
    play({
      source: x,
      ...(topic ? { topic } : { consulted: x.opened }),
      exclude: group.map((e) => e.iso),
    })
  }
  function details(x: Page) {
    try {
      const book = readBook()
      book.pages.find((p) => p.iso === x.iso)!.opened = true
      saveBook(book)
      inspect(x)
    } catch {
      say('閲覧記録を保存できませんでした。')
    }
  }
  return (
    <section className="shelf collection">
      <div className="eyebrow">
        <BookOpen size={18} /> COLLECTION
      </div>
      <h1>数学図鑑</h1>
      <p>出会った形を集めて、同じ構造の別の局面に挑戦しましょう。</p>
      {discoveries.error && <p role="alert">{discoveries.error}</p>}
      {notice && <p role="alert">{notice}</p>}
      <div className="actions games">
        {games.map((g) => (
          <button
            key={g}
            aria-label={label(g, setup.terms)}
            aria-pressed={game === g}
            onClick={() => {
              select(g)
              open(undefined)
              reveal(false)
            }}
          >
            {label(g, setup.terms)}
            <small>{pages.filter((x) => x.game === g).length}</small>
          </button>
        ))}
      </div>
      {!active ? (
        <>
          <div className="folio">
            <strong>{label(game, '併記')}</strong>
            <span>
              発見した分類　{discovered} / {ids.length}
            </span>
            <progress value={discovered} max={ids.length} />
          </div>
          <p className="quiet">
            攻略済みは、その分類の少なくとも一例で自力正解した印です。族全体の習熟度は評価しません。
          </p>
          <div className="taskGrid">
            {[...ids, 'other' as const].map((id) => {
              const examples = entries(id)
              const d = id === 'other' ? null : topics[id]
              return (
                <button
                  type="button"
                  className="panel task folioCard"
                  key={id}
                  onClick={() => {
                    reveal(false)
                    open(id)
                  }}
                >
                  <div className="folio">
                    <small>{d?.basis ?? 'その他'}</small>
                    <Stamp pages={examples} />
                  </div>
                  <strong>{d?.name ?? '未分類'}</strong>
                  {examples[0] ? (
                    <Thumbnail game={game} board={examples[0].board} />
                  ) : (
                    <div className="blank">
                      <BookOpen size={26} strokeWidth={1.4} />
                    </div>
                  )}
                  <small>{examples.length} 局面　›</small>
                </button>
              )
            })}
          </div>
        </>
      ) : (
        <>
          <button className="link" onClick={() => open(undefined)}>
            <ArrowLeft size={16} />
            分類一覧へ
          </button>
          <section className="panel definition">
            <div className="eyebrow">
              {definition?.basis ?? 'その他'}
              <Stamp pages={matches} />
            </div>
            <h2>{definition?.name ?? '未分類'}</h2>
            <p>{definition?.condition ?? '現在の分類条件に該当しなかった局面です。'}</p>
            {definition &&
              !!matches.length &&
              (unlocked || matches.some((x) => x.clears.length) ? (
                <p className="reason">{definition.explanation}</p>
              ) : (
                <button onClick={() => reveal(true)}>分類の解説を読む</button>
              ))}
            {!matches.length ? (
              <p>この分類の具体例は、問題に出会うと表示されます。</p>
            ) : (
              <>
                <p>図鑑の Practice は1問ずつ。通常競技の自己ベストには含めません。</p>
                <div className="actions">
                  {(['Mental', 'Analysis'] as const).map((d) => (
                    <button key={d} aria-pressed={d === division} onClick={() => choose(d)}>
                      {label(d, '併記')}
                    </button>
                  ))}
                  {active !== 'other' && (
                    <button className="practiceNew" onClick={() => exercise(matches[0]!, active)}>
                      <Shuffle size={16} />
                      {definition?.basis === '定理'
                        ? '同じ数学的族'
                        : definition?.basis === '個別計算'
                          ? '同じ計算条件'
                          : '同じ構造'}
                      で練習
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
          <h2>発見した局面 ・ {matches.length}</h2>
          <div className="taskGrid">
            {matches.map((x) => (
              <article className="panel task" key={x.iso}>
                <div className="folio">
                  <small>{date(x.first)} 発見</small>
                  <Stamp pages={[x]} />
                </div>
                <Thumbnail game={game} board={x.board} />
                <small>
                  {label(x.format, '一般')} ・ {x.seen} 回記録{x.opened ? ' ・ 解答参照済み' : ''}
                </small>
                <button onClick={() => exercise(x)}>
                  <RotateCcw size={16} />
                  この局面を再演習
                </button>
                <button className="link" onClick={() => details(x)}>
                  解答と解析を開く
                </button>
                <details>
                  <summary>攻略履歴</summary>
                  {x.clears.map((e) => (
                    <p key={e.division + e.format}>
                      初攻略 {date(e.at)} ・ {e.division} ・ {label(e.format, '一般')}
                    </p>
                  ))}
                  <small>直近の記録（最大20件）</small>
                  {x.events.map((e, i) => (
                    <p key={i}>
                      {date(e.at)} ・ {e.division} ・ {label(e.format, '一般')} ・ {e.result}
                    </p>
                  ))}
                </details>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
