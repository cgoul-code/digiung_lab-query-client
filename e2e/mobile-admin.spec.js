import { test, expect } from '@playwright/test'
import { mockApi } from './mockApi.js'
import {
  SMALL_PHONE, TABLET, expectDialogsFit, expectFullScreen, expectNoHorizontalOverflow, expectTapTarget,
} from './layout.js'

async function openPanel(page, title) {
  await page.getByRole('button', { name: 'Innstillinger' }).click()
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click()
  return page.getByRole('dialog', { name: title })
}

test.describe('phone (360 px): admin', () => {
  test.use(SMALL_PHONE)

  test('settings and the documents panel fill the screen; the list is cards', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Innstillinger' }).click()
    const settings = page.getByRole('dialog', { name: 'Innstillinger' })
    await expectFullScreen(settings)
    await expectTapTarget(settings.getByRole('button', { name: 'Lukk' }).first())
    await page.keyboard.press('Escape')

    const panel = await openPanel(page, 'Administrer dokumentbank')
    await expect(panel.getByText('Ungdata 2023')).toBeVisible()
    await expectFullScreen(panel)
    await expectDialogsFit(page)
    // No column headings on a phone: the filters sit above the cards.
    await expect(panel.getByText('Handling')).toHaveCount(0)
    await expect(panel.getByRole('group', { name: 'Filtrer listen' })).toBeVisible()
    const [edit] = await panel.getByRole('button', { name: 'Rediger' }).all()
    await expectTapTarget(edit)

    await edit.click()
    const editor = page.getByRole('dialog', { name: 'Rediger dokument' })
    await expectFullScreen(editor)
    await expectDialogsFit(page)
    await expectTapTarget(editor.getByRole('button', { name: 'Lagre' }))
    await page.keyboard.press('Escape')

    await panel.getByRole('button', { name: /Fra andre dokumentbanker/ }).click()
    await expectDialogsFit(page)
    await page.keyboard.press('Escape')
    await expectNoHorizontalOverflow(page)
  })

  test('the template wizard and the skills panel fit', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    const templates = await openPanel(page, 'Administrer analysemaler')
    await templates.getByRole('button', { name: '+ Ny analysemal (veiviser)' }).click()
    await templates.getByRole('button', { name: /Fyll inn eksempel/ }).click()
    for (const step of ['1. Om malen', '2. Per dokument', '3. Oppsummering']) {
      const tab = templates.getByRole('button', { name: step })
      await expectTapTarget(tab, 0)
      await tab.click()
      await expectDialogsFit(page)
    }
    // Closing asks before the filled-in veiviser is thrown away.
    page.once('dialog', d => d.accept())
    await templates.getByRole('button', { name: 'Lukk' }).click()
    await expect(templates).toHaveCount(0)

    const skills = await openPanel(page, 'Administrer skills')
    await skills.getByRole('button', { name: 'Rediger' }).click()
    await expectFullScreen(skills)
    await expectDialogsFit(page)
  })
})

test.describe('phone with the keyboard open', () => {
  test.use({ ...SMALL_PHONE, viewport: { width: 360, height: 400 } })

  test('a dialog shrinks to what is left and its buttons can still be reached', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Innstillinger' }).click()
    const settings = page.getByRole('dialog', { name: 'Innstillinger' })
    await expectFullScreen(settings)
    const close = settings.getByText('Lukk', { exact: true })
    await close.scrollIntoViewIfNeeded()
    await expect(close).toBeInViewport()
    await close.click()
    await expect(settings).toHaveCount(0)
  })
})

test.describe('tablet (768 px): admin', () => {
  test.use(TABLET)

  test('the documents panel lists cards and fits', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    const panel = await openPanel(page, 'Administrer dokumentbank')
    await expect(panel.getByText('Ungdata 2023')).toBeVisible()
    await expect(panel.getByText('Handling')).toHaveCount(0)
    await expectDialogsFit(page)
    await expectNoHorizontalOverflow(page)
  })
})
