import { useCallback, useState } from 'react'

// The server's limits for a skill's «top_k» (server/skills/service.py): the
// default for a skill that names none, and the most a request may ask for.
export const SKILL_TOP_K_DEFAULT = 10
export const SKILL_TOP_K_MAX = 100

// How many passages the active skill searches up: the skill's own number until
// the user picks another, and back to the skill's number whenever the skill or
// the bank changes. `skill` is the active skill's entry from /skills, or null.
export function useSkillTopK(skill, selectedIndex) {
  const fallback = Math.min(SKILL_TOP_K_MAX, Math.max(1, Number(skill?.top_k) || SKILL_TOP_K_DEFAULT))
  const owner = `${selectedIndex}\u0000${skill?.key || ''}\u0000${fallback}`
  const [chosen, setChosen] = useState({ owner, value: fallback })
  // Another skill, bank or skill default: start again from the skill's own
  // number (adjusted during render, so the old value is never shown or sent).
  if (chosen.owner !== owner) setChosen({ owner, value: fallback })
  const setTopK = useCallback((value) => setChosen({ owner, value }), [owner])
  return [chosen.owner === owner ? chosen.value : fallback, setTopK]
}
