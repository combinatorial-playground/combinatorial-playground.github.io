import { test, expect, type Page } from '@playwright/test'
test.use({ viewport: { width: 375, height: 720 }, isMobile: true, hasTouch: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await p.getByRole('button', { name, exact: true }).tap()
}
const card = (p: Page, id: string) => p.locator('[data-id="' + id + '"]')
const open = async (p: Page, id: string) => {
  if (id.endsWith('-best') && !(await card(p, id).isVisible()))
    await p.locator('.legacy > summary').tap()
  await card(p, id).locator('.primary').tap()
}
test('two Analysis problems resume on reload with notes and selected branch, Mental stays isolated', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Challenge', '試して考える')
  for (const id of ['rect-2x3-best', 'rect-4x4-all']) {
    await open(p, id)
    await click(p, '仮想盤面で試す', '2行1列', '仮に取る', '1行2列', '目印', '探索木', '★ ブックマーク')
    await p.getByLabel('自由メモ').fill(id)
    await p.getByLabel('自分の判定').selectOption('P')
    await click(p, '閉じる', '中断')
  }
  await p.reload()
  await click(p, 'Challenge')
  await open(p, 'rect-2x3-best')
  await expect(p.locator('.board')).toBeVisible()
  await expect(p.getByText('仮想盤面で試す')).toHaveCount(0)
  await expect(p.locator('.marked,.memoLine')).toHaveCount(0)
  await click(p, '中断', '試して考える')
  for (const id of ['rect-2x3-best', 'rect-4x4-all']) {
    await open(p, id)
    await expect(p.locator('.marked')).toHaveCount(1)
    await expect(p.locator('.memoLine')).toContainText(id)
    await click(p, '探索木')
    await expect(p.getByLabel('自由メモ')).toHaveValue(id)
    await expect(p.getByLabel('自分の判定')).toHaveValue('P')
    await expect(p.getByRole('button', { name: '★ ブックマーク' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await click(p, '閉じる', '中断')
  }
})
test('wrong answers disclose nothing, intentional reveal stays distinct from self-clear', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const WorkerBase = window.Worker
    window.Worker = class extends WorkerBase {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', (e) => sessionStorage.setItem('last', JSON.stringify(e.data)))
      }
    }
  })
  await p.goto('/')
  await click(p, 'Challenge')
  await open(p, 'rect-2x3-all')
  await click(p, '勝ち手なし', '解答を確定')
  await expect(p.locator('.last')).toContainText('不正解')
  expect(await p.evaluate(() => sessionStorage.getItem('last'))).toBe('{"correct":false}')
  await expect(p.locator('.review,.winning')).toHaveCount(0)
  await click(p, '解答を見る', '考え続ける', '2行3列', '解答を確定')
  await expect(p.getByText('正解！ ・ 自力クリア')).toBeVisible()
  await click(p, '一覧へ戻る')
  await expect(card(p, 'rect-2x3-all')).toContainText('自力クリア')
  await open(p, 'rect-2x3-best')
  await click(p, '解答を見る', '開示を確定')
  await expect(p.locator('.comparison')).toContainText('2行3列')
  await click(p, '一覧へ戻る')
  await open(p, 'rect-2x3-best')
  await click(p, '2行3列')
  await p.locator('.question .primary').tap()
  await expect(p.getByText('正解！ ・ 解答閲覧済み')).toBeVisible()
  expect(await p.evaluate(() => localStorage.getItem('playground.best.v1'))).toBeNull()
})
test('manual destinations, independent piles and cursor persist without automatic answers', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Challenge', '試して考える')
  await open(p, 'multi-five')
  await click(p, '仮想盤面で試す')
  const target = p.getByLabel('解析対象')
  await target.selectOption('1')
  await click(p, '探索木')
  await p.getByLabel('自分のSG').fill('11')
  await click(p, '閉じる', '山1・A', '仮に取る', '手動P', '探索木')
  await p.getByLabel('自分のSG').fill('9')
  await p.getByLabel('自由メモ').fill('仮説')
  await click(p, '閉じる', '戻す', '山1・A')
  await expect(p.locator('.caption')).toContainText('P ・ SG 9 ・ 仮説')
  await expect(p.locator('.noteBadge')).toHaveText('P')
  await click(p, '遷移先ラベル')
  await expect(p.locator('.noteBadge')).toHaveCount(0)
  await expect(p.locator('.caption')).toContainText('仮説')
  await click(p, '仮に取る')
  await target.selectOption('2')
  await expect(p.locator('.memoLine')).not.toContainText('仮説')
  await p.locator('.boardArea').focus()
  await p.keyboard.press('n')
  await expect(p.locator('.memoLine')).toContainText('N')
  await click(p, '手動未判定', '探索木')
  await p.getByLabel('自由メモ').press('p')
  await expect(p.getByLabel('自分の判定')).toHaveValue('')
  await p.getByLabel('自分のSG').fill('12')
  await click(p, '閉じる')
  await expect(p.locator('.pileSelect')).toContainText('山1 11 / 山2 12')
  await p.reload()
  await click(p, 'Challenge', '試して考える')
  await open(p, 'multi-five')
  await expect(target).toHaveValue('2')
  await target.selectOption('1')
  await expect(p.locator('.memoLine')).toContainText('仮説')
  await target.selectOption('0')
  await expect(p.locator('.memoLine')).toContainText('未判定')
  await click(p, '元の盤面に戻って解答')
  await expect(p.locator('.sgFields input').first()).toHaveValue('')
  await click(p, '中断', '頭の中で')
  await open(p, 'multi-five')
  await expect(p.locator('.piece')).toHaveCount(10)
  await expect(p.locator('.pileSelect,.quick,.noteBadge,.memoLine')).toHaveCount(0)
})
test('challenge completion restores the selected board and verifies the answer', async ({ page: p }) => {
  await p.goto('/')
  await click(p, 'Challenge', '試して考える')
  await open(p, 'finish-step')
  await click(p, '3', '仮想盤面で試す', '手動P', '中断')
  await open(p, 'finish-step')
  await expect(p.locator('.piece')).toHaveCount(14)
  await expect(p.locator('.memoLine')).toContainText('P')
  await click(p, '元の盤面に戻って解答', '2')
  await expect(p.locator('.piece.target')).toHaveCount(2)
  await click(p, '解答を確定')
  await expect(p.getByText('正解！ ・ 自力クリア')).toBeVisible()
})
