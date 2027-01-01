import { test, expect } from '@playwright/test'
import { chomp } from '../src/puzzle/boards'

test('a stationary Chomp board stays put across timer ticks, resize and zoom', async ({ page }) => {
  await page.addInitScript(
    (board) => {
      window.Worker = class {
        onmessage!: (message: { data: unknown }) => void
        terminate() {}
        postMessage() {
          queueMicrotask(() =>
            this.onmessage({
              data: {
                variants: [{ board, value: '' }],
                format: 'best',
                game: 'chomp',
                level: 5,
                rule: '選んだマスと、その右・下・右下を食べます。左上の毒を食べると負け。',
              },
            }),
          )
        }
      } as unknown as typeof Worker
    },
    chomp([5, 5, 4, 4, 4, 4]),
  )
  await page.goto('/')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Rush')
  await click('チョコ取り')
  await expect(page.getByRole('button', { name: '勝ち手', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '全勝ち手', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.locator('.legacy summary').click()
  for (const name of ['勝ち手', '達人', '即時解答', 'スタート']) await click(name)
  await expect(page.locator('.axes span')).toHaveText([
    '1',
    '2',
    '3',
    '4',
    '5',
    '1',
    '2',
    '3',
    '4',
    '5',
    '6',
  ])
  const first = page.getByRole('button', { name: '毒 1行1列' })
  await expect(first).toBeVisible()
  for (const [width, height] of [
    [1280, 601],
    [375, 667],
    [740, 355],
  ] as const) {
    await page.setViewportSize({ width, height })
    const trace = await first.evaluate(async (el) => {
      const positions = new Set<string>(),
        timer = new Set<string>()
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
      const start = performance.now()
      for (let frames = 0; performance.now() - start < 1400 || frames < 24; frames++) {
        await new Promise(requestAnimationFrame)
        const { x, y, width } = el.getBoundingClientRect()
        positions.add([x, y, width].join('/'))
        timer.add(document.querySelector('.scorebar')!.textContent!)
      }
      return { positions: [...positions], ticks: timer.size }
    })
    expect(trace.positions).toHaveLength(1)
    expect(trace.ticks).toBeGreaterThan(1)
  }
  const w = (await first.boundingBox())!.width
  await click('拡大')
  expect((await first.boundingBox())!.width).toBeGreaterThan(w)
  await click('縮小')
})
test('coordinates persist across reload and leave the same moves available', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('チョコ取りの行・列番号を表示').uncheck()
  await page.reload()
  await page.getByRole('button', { name: 'Challenge' }).click()
  await page.locator('[data-id=rect-2x3-all] .primary').click()
  await expect(page.locator('.piece')).toHaveCount(6)
  await expect(page.locator('.axes')).toHaveCount(0)
  await page.getByRole('button', { name: '2行3列' }).click()
  await page.getByRole('button', { name: '解答を確定' }).click()
  await expect(page.getByText('正解！ ・ 自力クリア')).toBeVisible()
  await expect(page.locator('.review .axes')).toHaveCount(0)
})
