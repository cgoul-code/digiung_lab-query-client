// Administering skills and which ones each bank offers. Calls take the server
// URL without its trailing slash and return the Response.
import { apiFetch } from './client.js'

function send(url, method, body) {
  return apiFetch(url, {
    method, headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

export function fetchAdminSkills(base) {
  return apiFetch(`${base}/admin/skills`)
}

// { label, description, top_k, dialog, prompt, banks } or { markdown, banks }
export function createSkill(base, body) {
  return send(`${base}/admin/skills`, 'POST', body)
}

export function updateSkill(base, key, body) {
  return send(`${base}/admin/skills/${encodeURIComponent(key)}`, 'PUT', body)
}

export function deleteSkill(base, key) {
  return send(`${base}/admin/skills/${encodeURIComponent(key)}`, 'DELETE')
}

export function saveBankSkills(base, indexName, skills) {
  return send(`${base}/admin/index-skills/${encodeURIComponent(indexName)}`, 'PUT', { skills })
}
