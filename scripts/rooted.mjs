// Run at both revisions with Node 24. Keep verification timing separate from metrics.
import { createServer } from 'vite'
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
try {
  const { generate, verify } = await vite.ssrLoadModule('/src/puzzle/generator.ts')
  const { defaults } = await vite.ssrLoadModule('/src/puzzle/types.ts')
  const { keys, components } = await vite.ssrLoadModule('/src/puzzle/classification.ts')
  const { Poset } = await vite.ssrLoadModule('/src/core/poset.ts')
  for (const level of [3, 5]) {
    const hist = {},
      seen = new Set(),
      times = [],
      checks = [],
      history = []
    const add = (k) => (hist[k] = (hist[k] ?? 0) + 1)
    let ratio = 0,
      size = 0
    for (let i = 1; i <= 100; i++) {
      const begin = performance.now()
      const { question: q, solution } = generate({
        game: 'general',
        structure: 'Rooted',
        rootPoison: true,
        format: 'all',
        mode: 'Practice',
        level,
        seed: i * 17313,
        weights: defaults.weights.Mental,
        recent: [],
        history,
      })
      const mid = performance.now()
      const r = verify(q, 'all')
      checks.push(performance.now() - mid)
      times.push(mid - begin)
      if (!r || JSON.stringify(r.wins) !== JSON.stringify(solution.answers)) throw Error()
      history.push({ question: q, profile: solution.profile })
      seen.add(keys('general', q).canonical)
      const p = new Poset(q.variants[0].board)
      const ids = p.ids(p.all & ~p.fixed)
      const parts = components(p, p.all & ~p.fixed)
      const chains = parts.every((a) =>
        a.every((x) => a.every((y) => (p.up(p.bit(x)) | p.down(p.bit(x))) & p.bit(y))),
      )
      const merge = ids.some((y) => p.covers.filter(([, to]) => to === y).length > 1)
      add(
        parts.length === 1
          ? merge
            ? 'joined'
            : 'tree'
          : chains
            ? 'chains'
            : merge
              ? 'partial'
              : 'forest',
      )
      add('parts' + parts.length)
      add('wins' + Math.min(r.wins.length, 3))
      const counts = ids.map((x) => p.ids(p.up(p.bit(x))).length)
      counts.forEach((n) => add('remove' + Math.min(5, n)))
      const max = Math.max(...counts) / ids.length
      if (max >= 0.75) add('large')
      ratio += max
      size += p.nodes.length
    }
    const stats = (arr) =>
      [arr.reduce((a, b) => a + b) / arr.length, arr.sort((a, b) => a - b)[94]].map((x) => +x.toFixed(3))
    console.log({
      level,
      hist,
      size: size / 100,
      maxRatio: ratio / 100,
      duplicates: 100 - seen.size,
      generate: stats(times),
      verify: stats(checks),
    })
  }
} finally {
  await vite.close()
}
