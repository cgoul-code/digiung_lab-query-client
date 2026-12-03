import { useCallback, useEffect, useState } from 'react'
import { fetchBankSkills } from '../api/catalog.js'
import { readJson } from '../api/client.js'

// The skills the selected bank offers, and which bank that list is for.
export function useBankSkills(server, selectedIndex, selectedIndexRef) {
  // The skills the selected bank offers, and the one picked instead of an
  // analysemal ('' when an analysemal runs).
  const [bankSkills, setBankSkills] = useState([])
  // Which bank bankSkills belongs to: right after a bank switch it still holds
  // the previous bank's list, which must not decide anything about this one.
  const [bankSkillsFor, setBankSkillsFor] = useState(null)
  const refreshBankSkills = useCallback(async () => {
    const index = selectedIndex
    if (!index) { setBankSkills([]); setBankSkillsFor(index); return }
    let list = null
    try {
      const res = await fetchBankSkills(server.replace(/\/$/, ''), index)
      list = await readJson(res)
    } catch { list = null }
    if (selectedIndexRef.current !== index) return   // a newer bank's list is on its way
    setBankSkills(Array.isArray(list) ? list : [])
    // A failed fetch says nothing about which skills the bank offers: leave
    // bankSkillsFor unset so an open samtale is not ended for it.
    setBankSkillsFor(Array.isArray(list) ? index : null)
  }, [server, selectedIndex, selectedIndexRef])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch, kicked off from here as before
  useEffect(() => { refreshBankSkills() }, [refreshBankSkills])

  return { bankSkills, bankSkillsFor, refreshBankSkills }
}
