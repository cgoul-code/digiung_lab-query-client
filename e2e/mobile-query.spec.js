import { test, expect } from '@playwright/test'
import { mockApi } from './mockApi.js'
import { PHONE, SMALL_PHONE, expectInsideViewport, expectNoHorizontalOverflow, expectTapTarget } from './layout.js'

// Opens every fold-out in the results, nested ones included.
async function expandResults(page) {
  const closed = page.locator('#analysis-results button[aria-expanded="false"]')
  for (let i = 0; i < 30 && await closed.count(); i++) await closed.first().click()
}

for (const [name, device] of [['390 px', PHONE], ['360 px', SMALL_PHONE]]) {
  test.describe(`phone (${name}): query flow`, () => {
    test.use(device)

    test('a skill question with its sources fits the screen', async ({ page }) => {
      await mockApi(page)
      await page.goto('/')
      await page.getByRole('button', { name: /^Oppsummering/ }).click()
      await page.getByLabel('Spørsmål til dokumentene').fill('Hva med skjermtid?')
      const ask = page.getByRole('button', { name: 'Spør', exact: true })
      await expectTapTarget(ask)
      await ask.click()
      await expect(page.getByText('Kort svar', { exact: true })).toBeVisible()

      // Follow-up row: «Spør videre» and «Ny samtale» side by side, in view.
      await expectInsideViewport(page.getByRole('button', { name: 'Ny samtale' }).first())
      await expectTapTarget(page.getByRole('button', { name: 'Kopier' }))
      await expectTapTarget(page.getByRole('button', { name: '.md' }))

      await page.getByRole('button', { name: /^Kilder/ }).click()
      await page.getByRole('button', { name: 'Vis utdrag' }).first().click()
      await expectNoHorizontalOverflow(page)
    })

    test('an analysis, its breakdown, filters and depth fit the screen', async ({ page }) => {
      await mockApi(page)
      await page.goto('/')
      await page.getByRole('button', { name: /^Problemer/ }).click()
      await page.getByLabel('Spørsmål til dokumentene').fill('Hva med skjermtid?')
      await page.getByRole('button', { name: 'Analyser' }).click()
      await expect(page.getByText('Økt skjermtid')).toBeVisible()
      await expectTapTarget(page.getByRole('link', { name: 'Last ned rapport (.docx)' }), 44)

      await expandResults(page)
      await expectNoHorizontalOverflow(page)

      await page.getByRole('button', { name: 'Analysedybde' }).click()
      await page.getByRole('button', { name: 'Filtre' }).click()
      await expectNoHorizontalOverflow(page)
      for (const select of await page.locator('#run-filters button[aria-haspopup]').all()) {
        await select.click()
        await expectNoHorizontalOverflow(page)
        await select.click()
      }
      await expectInsideViewport(page.getByRole('button', { name: 'Bruk filtre' }))
    })
  })
}
