import { useState, useRef } from 'react'
import { readBook, saveBook, register, type Encounter, type Discovery, type Page } from '../puzzle/book'
import { topics } from '../puzzle/taxonomy'
import { label } from './labels'

export type Collect = (items: Encounter[]) => void
function solve(items: Encounter[]) {
  return new Promise<{ batch: Discovery[]; missed: number }>((resolve, reject) => {
    const w = new Worker(new URL('../puzzle/collection.worker.ts', import.meta.url), { type: 'module' })
    const stop = () => {
      clearTimeout(timeout)
      w.terminate()
    }
    const timeout = setTimeout(() => {
      stop()
      reject()
    }, 10000)
    w.onmessage = ({ data }) => {
      stop()
      resolve(data)
    }
    w.onerror = () => {
      stop()
      reject()
    }
    w.postMessage(items)
  })
}
export function useDiscoveries() {
  const [added, set] = useState<Page[]>([])
  const [error, warn] = useState('')
  const [pending, wait] = useState(false)
  const serial = useRef(Promise.resolve())
  const outstanding = useRef(0)
  const token = useRef(0)
  const clear = () => {
    token.current++
    set([])
    warn('')
  }
  const collect: Collect = (items) => {
    if (!items.length) return
    clear()
    const id = token.current
    outstanding.current++
    wait(true)
    serial.current = serial.current.then(async () => {
      try {
        const { batch, missed } = await solve(items)
        const book = readBook()
        const pages = register(book, batch)
        saveBook(book)
        if (id === token.current) {
          set(pages)
          if (missed) warn(missed + '問は未判定のため登録していません。')
        }
      } catch {
        warn('図鑑に登録できませんでした。計算時間、保存容量、記録の版をご確認ください。')
      } finally {
        if (--outstanding.current === 0) wait(false)
      }
    })
  }
  return { added, error, pending, collect, clear }
}
export function Discoveries({ added, error, pending }: ReturnType<typeof useDiscoveries>) {
  if (!pending && !error && !added.length) return <div className="noDiscovery" aria-hidden="true" />
  return (
    <aside className="found">
      {error && <span role="alert">{error}</span>}
      {pending
        ? '図鑑を更新中…'
        : !!added.length && (
            <details>
              <summary aria-live="polite">図鑑に新規登録 +{added.length}</summary>
              {added.map((x) => (
                <p key={x.iso}>
                  {label(x.game, '併記')} ・ {x.ids.map((k) => topics[k].name).join('、') || '未分類'}
                </p>
              ))}
            </details>
          )}
    </aside>
  )
}
