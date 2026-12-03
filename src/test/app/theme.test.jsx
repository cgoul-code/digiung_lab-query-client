// Characterization tests: the colour theme (Innstillinger → Fargetema).
// applyTheme() mutates module-level style objects, so every test starts by
// setting the theme it expects.
import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { renderApp } from '../renderApp.jsx'
import { App } from '../../app/App.jsx'

async function pickTheme(user, label) {
  await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
  await user.click(screen.getByRole('button', { name: /^Fargetema/ }))
  await user.click(screen.getByRole('button', { name: label }))
}

describe('theme', () => {
  it('starts in the light theme', async () => {
    await renderApp()
    expect(document.body.style.background).toBe('rgb(245, 247, 250)')
    await waitFor(() => expect(window.localStorage.getItem('digiung_lab.theme')).toBe('slate'))
  })

  it('switching to "Mørk" repaints the page and is remembered', async () => {
    const { user } = await renderApp()
    await pickTheme(user, 'Mørk')
    expect(document.body.style.background).toBe('rgb(11, 13, 20)')
    expect(document.body.style.color).toBe('rgb(238, 240, 245)')
    expect(window.localStorage.getItem('digiung_lab.theme')).toBe('dark')
    // Back to light for the tests that follow.
    // The modal stays open on the theme pane.
    await user.click(screen.getByRole('button', { name: 'Lys' }))
    expect(document.body.style.background).toBe('rgb(245, 247, 250)')
  })

  it('restores the saved theme on load', async () => {
    window.localStorage.setItem('digiung_lab.theme', 'dark')
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    expect(document.body.style.background).toBe('rgb(11, 13, 20)')
  })

  // Audit H5: the header background was hardcoded light, so in "Mørk" the
  // near-white title sat on a near-white header.
  it('the header is dark in the dark theme (H5)', async () => {
    window.localStorage.setItem('digiung_lab.theme', 'dark')
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    expect(document.querySelector('header').style.background).toBe('rgba(11, 13, 20, 0.85)')
  })

  // Audit H5: the shared button/input styles were built once with the light
  // palette and stayed white in "Mørk".
  it('shared button and input styles follow the theme (H5)', async () => {
    window.localStorage.setItem('digiung_lab.theme', 'dark')
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Administrer dokumentbank/ }))
    const ghost = await screen.findByRole('button', { name: '+ Ny dokumentbank' })
    expect(ghost.style.background).toBe('rgb(17, 20, 28)')   // INK_DARK.surface
  })
})
