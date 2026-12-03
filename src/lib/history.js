import { QUERY_TYPES, queryTypeLabel } from './registry.js'
import { HISTORY_STORAGE_KEY } from './storage.js'

export const HISTORY_MAX = 40

// ── Conversation log persistence ──────────────────────────────────────────────
// No backend user system exists, so "follows the user" = persisted in this
// browser's localStorage. Full results are stored so a conversation reopens
// instantly; on quota overflow we trim the oldest entries and retry.
// localStorage key is namespaced per signed-in user so multiple users on a
// shared browser don't see each other's log; null = anonymous/auth-off.
export function historyKey(user) { return user ? `${HISTORY_STORAGE_KEY}.${user}` : HISTORY_STORAGE_KEY }
export function loadHistory(user) {
  try {
    const arr = JSON.parse(window.localStorage.getItem(historyKey(user)) || '[]')
    return Array.isArray(arr) ? arr : []
  } catch { return [] }
}
export function persistHistory(list, user) {
  let arr = list.slice(0, HISTORY_MAX)
  while (arr.length) {
    try { window.localStorage.setItem(historyKey(user), JSON.stringify(arr)); return arr }
    catch { arr = arr.slice(0, Math.max(0, arr.length - 3)) }  // drop oldest, retry
  }
  try { window.localStorage.removeItem(historyKey(user)) } catch { /* ignore */ }
  return arr
}

export function conversationTitle(entry) {
  if (entry.question && entry.question.trim()) return entry.question.trim()
  const qt = QUERY_TYPES.find(q => q.key === entry.queryType)
  if (qt) return qt.label
  return 'Analyse'
}

// What ran: the analysemal's display name, or the skill's.
// A skill run (quick answer) rather than an analysemal.
export function isSkillEntry(entry) {
  return entry.mode === 'skill' || !!entry.skill
}

export function conversationKind(entry) {
  if (isSkillEntry(entry)) return entry.result?.skill_label || entry.skill || 'Skill'
  const key = entry.queryType || entry.result?.query_type
  return key ? queryTypeLabel(key) : ''
}
