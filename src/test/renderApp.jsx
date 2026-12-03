import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../app/App.jsx'

// Renders the whole app (as main.jsx does, minus StrictMode) and waits until
// the bootstrap calls have landed: the bank selector is filled and the
// template tiles are shown.
export async function renderApp() {
  const user = userEvent.setup()
  const utils = render(<App />)
  const bankSelect = await screen.findByDisplayValue('Ungdata-rapporter')
  await screen.findByRole('button', { name: /^Fri dybdeanalyse/ })
  return { user, bankSelect, ...utils }
}
