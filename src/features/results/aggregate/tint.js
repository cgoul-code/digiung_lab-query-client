import { C } from '../../../theme/theme.js'

// The margin-stripe colour an author chose for a field. Legacy 'danger' → red.
export function tintFor(field) {
  if (!field.tone) return undefined
  return field.tone === 'danger' ? C.danger : field.tone
}
