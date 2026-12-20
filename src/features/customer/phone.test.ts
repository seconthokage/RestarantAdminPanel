import { describe, expect, it } from 'vitest'
import { formatPhone, normalizePhone } from './phone'

describe('phone', () => {
  it('normalizes common inputs', () => {
    expect(normalizePhone('90 123 45 67')).toBe('+998901234567')
    expect(normalizePhone('+998 90 123 45 67')).toBe('+998901234567')
    expect(normalizePhone('998901234567')).toBe('+998901234567')
    expect(normalizePhone('90 123')).toBeNull()
    expect(normalizePhone('')).toBeNull()
  })
  it('formats progressively', () => {
    expect(formatPhone('')).toBe('')
    expect(formatPhone('9')).toBe('+998 9')
    expect(formatPhone('901234567')).toBe('+998 90 123 45 67')
    expect(formatPhone('+998901234567899')).toBe('+998 90 123 45 67')
  })
})
