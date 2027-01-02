import { Poset } from '../core/poset'
import { analyze } from '../analysis/solver'
import { chomp, divisor, divisors } from './boards'
import { classify, components, keys, orderKey, rows, transpose } from './classification'
import { pileBoard } from './manual'
import type { Board, Game } from './types'
import { topics, type Topic } from './taxonomy'

// Compare entire directed covers and poison, never just the partition invariants.
// Above budget, a labeled match is still safe, but renamings may be missed.
export function orderIso(b: Board) {
  const p = new Poset(b)
  const cells = new Map<string, string[]>()
  let cost = 1
  for (const x of p.nodes) {
    const bit = p.bit(x)
    const code = [Number(!!(bit & p.poison)), p.ids(p.down(bit)).length, p.ids(p.up(bit)).length].join(
      ',',
    )
    const group = cells.get(code) ?? []
    cost *= group.push(x)
    if (cost > 720) return 'labeled:' + orderKey(p, p.nodes)
    cells.set(code, group)
  }
  const groups = [...cells.keys()].sort().map((k) => cells.get(k)!)
  let best: string | undefined
  const order: string[] = []
  function visit(i: number, left: string[]) {
    if (i === groups.length) {
      const indices = new Map(order.map((x, k) => [x, k]))
      const candidate = JSON.stringify([
        order.map((x) => Number(!!(p.bit(x) & p.poison))),
        p.covers.map(([x, y]) => [indices.get(x), indices.get(y)]).sort(),
      ])
      if (!best || candidate < best) best = candidate
    } else if (!left.length) visit(i + 1, groups[i + 1] ?? [])
    else
      for (const x of left) {
        order.push(x)
        visit(
          i,
          left.filter((y) => y !== x),
        )
        order.pop()
      }
  }
  visit(0, groups[0] ?? [])
  return 'iso:' + best
}
export function separate(b: Board) {
  const p = new Poset(b)
  if (!b.piles || b.piles.length < 2 || p.mask(b.piles.flat()) !== p.all)
    throw Error('山の構成が不正です')
  return b.piles.map((ids, i) => {
    const part = pileBoard(b, i + 1)
    const untag = (id: string) => (id.startsWith(i + ':') ? id.slice(id.indexOf(':') + 1) : id)
    const heap: Board = {
      nodes: ids.map(untag),
      relations: part.relations.map(([a, c]) => [untag(a), untag(c)]),
      poison: part.poison!.map(untag),
    }
    new Poset(heap)
    return heap
  })
}
export function position(game: Game, b: Board) {
  const p = new Poset(b)
  const exact = JSON.stringify([
    game,
    orderKey(p, p.nodes),
    b.piles?.map((ids) => [...ids].sort()),
    b.dividend,
  ])
  const shape = { variants: [{ board: b, value: '' }], parameter: '', rule: '' }
  let canonical: string
  switch (game) {
    case 'chomp': {
      if (!b.nodes.length || b.nodes.some((x) => !/^([1-9]\d?),([1-9]\d?)$/.test(x)))
        throw Error('座標が不正です')
      const r = rows(b.nodes)
      if (
        r.reduce((n, w) => n + w, 0) !== b.nodes.length ||
        !Array.from(r).every((x, i) => x > 0 && (!i || x <= r[i - 1]!)) ||
        orderKey(p, p.nodes) !== orderKey(new Poset(chomp(r)), p.nodes)
      )
        throw Error('Chomp の順序が不正です')
      canonical = keys(game, shape).canonical
      break
    }
    case 'general':
      canonical = orderIso(b)
      break
    case 'multi':
      canonical = JSON.stringify(separate(b).map(orderIso).sort())
      break
    case 'nim': {
      for (const heap of separate(b)) {
        const h = new Poset(heap)
        if (h.poison || h.nodes.some((x) => (h.up(h.bit(x)) | h.down(h.bit(x))) !== h.all))
          throw Error('鎖ではありません')
      }
      canonical = keys(game, shape).canonical
      break
    }
    case 'divisor': {
      const n = b.dividend ?? Math.max(...b.nodes.map(Number))
      const all = divisors(n)
      if (
        !b.nodes.includes('1') ||
        b.nodes.some((x) => !all.includes(x) || divisors(Number(x)).some((d) => !b.nodes.includes(d))) ||
        orderKey(p, p.nodes) !== orderKey(new Poset(divisor([...b.nodes])), p.nodes)
      )
        throw Error('約数の順序が不正です')
      canonical = JSON.stringify([n, keys(game, shape).canonical])
      break
    }
  }
  return { exact, iso: JSON.stringify([game, canonical]) }
}

// Called after play or in the exercise worker. No solver output enters a live round.
export function identify(game: Game, b: Board, limit = 10000) {
  const identity = position(game, b)
  const p = new Poset(b)
  const result = analyze(p, p.all, limit)
  if (result.status !== 'complete') throw Error('分類は未判定です')
  const profile = classify(game, b, result.wins)
  const ids: Topic[] = []
  const add = (id: Topic, condition: boolean) => {
    if (condition) ids.push(id)
  }
  switch (profile.kind) {
    case 'chomp': {
      const r = rows(b.nodes)
      const h = r.length,
        w = r[0]!
      const hook = w > 1 && h > 1 && r[1] === 1
      const pair = [r, transpose(r)].some((a) => a.length === 2 && a[0] === a[1]! + 1)
      add('line', h === 1 || w === 1)
      add('double', h === 2 || w === 2)
      add('hook', hook)
      add('equalHook', hook && w === h)
      add('twoP', pair)
      add('rect', profile.steps === 0 && b.nodes.length > 1)
      add('steps', profile.steps >= 2)
      add('otherP', result.pn === 'P' && !pair && !(hook && w === h))
      break
    }
    case 'general': {
      const safe = p.all & ~p.fixed
      const count = components(p, safe).length
      const merge = p
        .ids(safe)
        .some((y) => p.covers.filter(([x, z]) => y === z && safe & p.bit(x)).length > 1)
      add('chain', profile.chain)
      add('anti', profile.antichain)
      add('tree', profile.tree && !profile.chain)
      add('diamond', profile.lattice && p.nodes.length === 4 && profile.width === 2)
      add('lattice', profile.lattice)
      add('split', count > 1)
      add('partial', count > 1 && merge)
      add('merge', count === 1 && merge)
      break
    }
    case 'nim': {
      const two = profile.sizes.length === 2 && profile.sizes.every((n) => n > 0)
      add('pair', two)
      add('equal', two && profile.sizes[0] === profile.sizes[1])
      add('zero', profile.xor === 0)
      add('several', result.wins.length > 1)
      break
    }
    case 'multi': {
      const signatures = separate(b).map(orderIso)
      add('chains', !p.poison && profile.heaps.every((h) => h.chain))
      add('copies', new Set(signatures).size < signatures.length)
      add(
        'branched',
        profile.heaps.some((h) => h.width > 1),
      )
      add(
        'unlike',
        new Set(profile.heaps.map((h, i) => [b.piles![i]!.length, h.height, h.width].join(','))).size >
          1,
      )
      add('cancel', result.sg === 0)
      break
    }
    case 'divisor': {
      if (!b.dividend) break
      const dimensions = profile.exponents.length
      add('power', dimensions === 1)
      add('plane', dimensions === 2)
      add('space', dimensions > 2)
      add('initial', !!b.dividend && profile.initial)
      add('ideal', !!b.dividend && !profile.initial)
    }
  }
  return {
    ...identity,
    ids,
    families: ids.filter((k) => topics[k].basis === '定理'),
    structures: ids.filter((k) => topics[k].basis === '構造'),
    computed: ids.filter((k) => topics[k].basis === '個別計算'),
  }
}
