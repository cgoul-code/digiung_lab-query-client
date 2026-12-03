import { useEffect } from 'react'

// A skill switched off for this bank — or a bank without it — falls back to
// the analysemaler. An open samtale with it cannot be continued; say so
// rather than let the next question quietly start an analysis. The samtale
// reopened from the logg (reopenedSessionRef) was asked to continue, so
// failing to is an error; one started here just ends quietly.
export function useDropUnofferedSkill({
  bankSkills, bankSkillsFor, selectedIndex, activeSkill, setActiveSkill,
  skillSessionId, setSkillSessionId, reopenedSessionRef, setStatus, setStatusErr,
}) {
  useEffect(() => {
    if (bankSkillsFor !== selectedIndex) return
    if (activeSkill && !bankSkills.some(s => s.key === activeSkill)) {
      setActiveSkill('')
      if (skillSessionId != null) {
        const reopened = skillSessionId === reopenedSessionRef.current
        setSkillSessionId(null)
        setStatusErr(reopened)
        setStatus(reopened
          ? `Skillen «${activeSkill}» er ikke slått på for denne dokumentbanken, så samtalen kan ikke fortsettes. Et nytt spørsmål starter en analyse.`
          : `Denne dokumentbanken har ikke skillen «${activeSkill}». Neste spørsmål starter en ny analyse.`)
      }
    }
  }, [bankSkills, bankSkillsFor, selectedIndex, activeSkill, setActiveSkill, skillSessionId, setSkillSessionId, reopenedSessionRef, setStatus, setStatusErr])
}
