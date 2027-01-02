import { Poset } from '../core/poset'
import {
  games,
  formats,
  type Game,
  type Format,
  type Division,
  type Board,
  type Question,
} from './types'
import { normalizationVersion, taxonomyVersion, topics, type Topic } from './taxonomy'

export type Encounter = { q: Question; division: Division; answer: string | null; assisted: boolean }
export type Example = {
  game: Game
  board: Board
  format: Format
  iso: string
  ids: Topic[]
  rule: string
  origin: string
}
export type Event = {
  division: Division
  format: Format
  result: '発見' | '自力正解' | '解答参照' | '誤答'
  at: number
  questionId: string
}
export type Discovery = Example & { event: Event }
export type Page = Example & {
  events: Event[]
  seen: number
  first: number
  opened: boolean
  clears: Event[]
}
export type Book = { schema: 1; normalization: number; definitions: number; pages: Page[] }
export const storageKey = 'playground.collection.v1'
export const emptyBook = (): Book => ({
  schema: 1,
  normalization: normalizationVersion,
  definitions: taxonomyVersion,
  pages: [],
})
const maxSize = 1200000
const maxPages = 500
const invalid = () => {
  throw Error('図鑑の版・記録を確認できません。保存データは変更していません。')
}
function checkEvent(e: Event) {
  return (
    ['Mental', 'Analysis'].includes(e.division) &&
    formats.includes(e.format) &&
    Number.isSafeInteger(e.at) &&
    typeof e.questionId === 'string' &&
    ['発見', '自力正解', '解答参照', '誤答'].includes(e.result)
  )
}
export function readBook(): Book {
  const raw = localStorage.getItem(storageKey)
  if (raw === null) return emptyBook()
  if (raw.length > maxSize) invalid()
  const book: Book = JSON.parse(raw)
  if (
    book.schema !== 1 ||
    book.definitions !== taxonomyVersion ||
    book.normalization !== normalizationVersion ||
    !Array.isArray(book.pages) ||
    book.pages.length > maxPages
  )
    invalid()
  const seen = new Set<string>()
  for (const x of book.pages) {
    if (
      typeof x.iso !== 'string' ||
      seen.has(x.iso) ||
      typeof x.origin !== 'string' ||
      typeof x.rule !== 'string' ||
      !games.includes(x.game) ||
      !formats.includes(x.format) ||
      x.format === 'completion' ||
      typeof x.opened !== 'boolean' ||
      !Array.isArray(x.ids) ||
      new Set(x.ids).size !== x.ids.length ||
      x.ids.some((id) => typeof id !== 'string') ||
      x.ids.some((id) => !Object.hasOwn(topics, id) || topics[id].game !== x.game) ||
      !Array.isArray(x.events) ||
      !x.events.length ||
      x.events.length > 20 ||
      !x.events.every(checkEvent) ||
      !Array.isArray(x.clears) ||
      x.clears.some((e) => !checkEvent(e) || e.result !== '自力正解') ||
      !Number.isSafeInteger(x.first) ||
      !Number.isSafeInteger(x.seen) ||
      x.seen < 1
    )
      invalid()
    const b = x.board
    if (!b.nodes.length || b.nodes.length > 64 || b.relations.length > 4096) invalid()
    const p = new Poset(b)
    if (
      b.dividend !== undefined &&
      (!Number.isSafeInteger(b.dividend) || b.dividend < 1 || b.dividend > 360)
    )
      invalid()
    if (x.game === 'chomp' && b.nodes.some((id) => !/^([1-9]\d?),([1-9]\d?)$/.test(id))) invalid()
    if (x.game === 'multi' || x.game === 'nim') {
      if (
        !b.piles ||
        b.piles.length > 16 ||
        !b.piles.every(Array.isArray) ||
        p.mask(b.piles.flat()) !== p.all
      )
        invalid()
    } else if (b.piles) invalid()
    seen.add(x.iso)
  }
  return book
}
export function saveBook(book: Book) {
  const raw = JSON.stringify(book)
  if (raw.length > maxSize || book.pages.length > maxPages) throw Error('図鑑の保存上限です')
  localStorage.setItem(storageKey, raw)
}
export function register(book: Book, batch: Discovery[]) {
  const added: Page[] = []
  const known = new Map(book.pages.map((x) => [x.iso, x]))
  for (const { event, ...data } of batch) {
    let x = known.get(data.iso)
    if (!x) {
      x = { ...data, first: event.at, seen: 0, events: [], clears: [], opened: false }
      known.set(x.iso, x)
      book.pages.push(x)
      added.push(x)
    }
    x.seen++
    // A solution consulted in this attempt cannot confer an independent clear.
    const e = { ...event }
    if (
      e.result === '自力正解' &&
      !x.clears.some((c) => c.division === e.division && c.format === e.format)
    )
      x.clears.push(e)
    if (e.result === '解答参照') x.opened = true
    x.events = [e, ...x.events].slice(0, 20)
  }
  return added
}
export function status(pages: Page[]) {
  return !pages.length ? '未発見' : pages.some((p) => p.clears.length) ? '攻略済み' : '発見済み'
}
export type Drill = { source: Example; topic?: Topic; exclude: string[]; consulted?: boolean }
export function question(x: Example): Question {
  return {
    id: x.origin,
    game: x.game,
    format: x.format,
    variants: [{ board: x.board, value: '' }],
    parameter: '',
    rule: x.rule,
    generator: 'collection-v1',
    level: 3,
    seed: 0,
  }
}
