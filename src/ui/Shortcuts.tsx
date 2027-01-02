import { useState } from 'react'
const storage = 'playground.manual.keys.v1'
export const defaults = ['P', 'N', 'X', 'M']
export function usable(keys: string[]) {
  return (
    Array.isArray(keys) &&
    keys.length === 4 &&
    new Set(keys).size === 4 &&
    keys.every((k) => typeof k === 'string' && /^[A-Z]$/.test(k))
  )
}
export function readKeys() {
  try {
    const keys = JSON.parse(localStorage.getItem(storage) ?? 'null')
    if (usable(keys)) return keys as string[]
  } catch {}
  return defaults
}
export function Shortcuts() {
  const [keys, change] = useState(readKeys)
  const [notice, say] = useState('')
  function save(next: string[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      change(next)
      say('保存しました')
    } catch {
      say('保存できませんでした')
    }
  }
  return (
    <details className="keys">
      <summary>仮想盤面のキー設定</summary>
      <p>
        駒にカーソルを合わせて遷移先を記録します。駒の外では現在の局面を記録します。解答用のキーは変わりません。
      </p>
      <div className="actions">
        {['P 判定', 'N 判定', '判定を消去', '目印'].map((name, i) => (
          <label key={i}>
            {name}{' '}
            <input
              maxLength={1}
              value={keys[i]}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                say('')
                change(keys.map((k, j) => (i === j ? e.target.value.toUpperCase() : k)))
              }}
            />
          </label>
        ))}
      </div>
      {!usable(keys) && <p role="alert">重複しない英字 A〜Z を選んでください。</p>}
      <div className="actions">
        <button disabled={!usable(keys)} onClick={() => save(keys)}>
          キーを保存
        </button>
        <button onClick={() => save(defaults)}>初期配置</button>
        {notice}
      </div>
    </details>
  )
}
