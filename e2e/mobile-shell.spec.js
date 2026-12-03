import { test, expect } from '@playwright/test'
import { mockApi } from './mockApi.js'
import { PHONE, TABLET, expectInsideViewport, expectNoHorizontalOverflow, expectTapTarget } from './layout.js'

test.describe('phone (390 px): app shell', () => {
  test.use(PHONE)

  test('fits the screen, with the samtalelogg closed and settings in reach', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await expect(page.getByLabel('Dokumentbank', { exact: true })).toHaveValue('ungdata')
    await expectNoHorizontalOverflow(page)

    await expect(page.getByRole('dialog', { name: 'Samtalelogg' })).toHaveCount(0)
    const settings = page.getByRole('button', { name: 'Innstillinger' })
    await expectInsideViewport(settings)
    await expectTapTarget(settings)
    await expectInsideViewport(page.getByRole('button', { name: 'Analyser' }))

    // The «i» beside the name opens across the screen, not off its edge.
    await page.getByRole('button', { name: 'Om Om DokumentLab' }).click()
    await expectInsideViewport(page.getByRole('group', { name: 'Om DokumentLab' }))
    await expectNoHorizontalOverflow(page)
  })

  test('the samtalelogg is a drawer: Escape closes it and focus goes back', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    const opener = page.getByRole('button', { name: 'Samtalelogg' })
    await expectTapTarget(opener)
    await opener.click()
    const drawer = page.getByRole('dialog', { name: 'Samtalelogg' })
    await expect(drawer).toBeVisible()
    await expectInsideViewport(drawer)
    await expectNoHorizontalOverflow(page)

    await page.keyboard.press('Tab')
    expect(await drawer.evaluate(el => el.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    await expect(opener).toBeFocused()

    // The backdrop closes it too.
    await opener.click()
    await page.mouse.click(380, 400)
    await expect(drawer).toHaveCount(0)
  })
})

test.describe('tablet (768 px): app shell', () => {
  test.use(TABLET)

  test('keeps the bank picker in the top bar and opens the samtalelogg over the page', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await expect(page.locator('header select')).toHaveValue('ungdata')
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Samtalelogg' }).click()
    await expect(page.getByRole('dialog', { name: 'Samtalelogg' })).toBeVisible()
  })
})
