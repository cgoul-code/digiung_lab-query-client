import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QuestionInput } from '../../features/query/QuestionInput.jsx'
import { C } from '../../theme/theme.js'

const props = {
  loading: false, question: '', setQuestion: () => {}, error: '', runQuery: () => {},
  placeholder: 'Spør', health: { state: 'ready' }, openSkillSession: null,
  activeSkill: '', newSkillSession: () => {}, cancelRun: () => {},
}

// jsdom normalises hex colours to rgb(), so compare through a probe element.
const css = value => { const el = document.createElement('div'); el.style.color = value; return el.style.color }

describe('QuestionInput highlight', () => {
  it('is drawn with the accent border and ring without focus', () => {
    render(<QuestionInput {...props} />)
    const field = screen.getByPlaceholderText('Spør')
    expect(document.activeElement).not.toBe(field)
    expect(field.style.borderColor).toBe(css(C.accent))
    expect(field.style.boxShadow).toContain(css(C.accentSoft))
  })

  it('switches to the danger colours on an error', () => {
    render(<QuestionInput {...props} error="Skriv et spørsmål" />)
    const field = screen.getByPlaceholderText('Spør')
    expect(field.style.borderColor).toBe(css(C.danger))
    expect(field.style.boxShadow).toContain(css(C.dangerBg))
  })
})
