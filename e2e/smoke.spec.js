import { test, expect } from '@playwright/test'
import { mockApi } from './mockApi.js'
import { API_BASE, aggregateJobId } from '../src/test/mocks/fixtures.js'

test('analysis happy path: load, run a template, see the result and the log entry', async ({ page }) => {
  const calls = await mockApi(page)
  await page.goto('/')

  const bank = page.locator('header select')
  await expect(bank).toHaveValue('ungdata')
  await expect(bank.locator('option')).toHaveText(['Ungdata-rapporter', 'Velferd og NAV'])
  await expect(page.getByRole('progressbar')).toHaveCount(0)

  // «Eksempler» fills the field with a stored question and does not run it.
  const field = page.getByLabel('Spørsmål til dokumentene')
  await page.getByRole('button', { name: 'Eksempler' }).click()
  await page.getByRole('dialog', { name: 'Eksempler på spørsmål' })
    .getByRole('button', { name: 'Hvordan har ensomhet utviklet seg?' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(field).toHaveValue('Hvordan har ensomhet utviklet seg?')
  await expect(field).toBeFocused()
  expect(calls.filter(c => c.method === 'POST')).toEqual([])

  await page.getByRole('button', { name: /^Problemer/ }).click()
  await page.getByRole('button', { name: /^Fri dybdeanalyse/ }).click()
  await page.getByLabel('Spørsmål til dokumentene').fill('Hva med skjermtid?')
  await page.getByRole('button', { name: 'Analyser' }).click()

  await expect(page.getByText('Økt skjermtid')).toBeVisible()
  await expect(page.getByText('3 dokumenter · 2 med funn · 2 resultater')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Last ned rapport (.docx)' }))
    .toHaveAttribute('href', `${API_BASE}/aggregate/report/${aggregateJobId}`)

  const sidebar = page.locator('aside', { hasText: 'Samtalelogg' })
  await expect(sidebar.getByText('Hva med skjermtid?')).toBeVisible()

  const start = calls.find(c => c.method === 'POST' && c.path === '/aggregate/stream')
  expect(start.body).toMatchObject({ question: 'Hva med skjermtid?', query_type: 'free', index_name: 'ungdata' })
})

test('skill answer and the document admin drawer', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')

  await page.getByRole('button', { name: /^Oppsummering/ }).click()
  await page.getByLabel('Spørsmål til dokumentene').fill('Hva med skjermtid?')
  await page.getByRole('button', { name: 'Spør', exact: true }).click()
  await expect(page.getByText('Kort svar', { exact: true })).toBeVisible()
  await expect(page.getByText('Kilder (2)')).toBeVisible()

  await page.getByRole('button', { name: 'Innstillinger' }).click()
  await page.getByRole('button', { name: /^Administrer dokumentbank/ }).click()
  await expect(page.getByText('Skjermbruk blant unge')).toBeVisible()
})
