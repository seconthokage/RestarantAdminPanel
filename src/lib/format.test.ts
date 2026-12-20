import { describe, expect, it } from 'vitest'
import { formatChartDate, formatDate, formatNumber } from './format'

describe('format', () => {
  it('writes Uzbek dates without relying on browser locale data', () => {
    const iso = new Date(2026, 11, 9, 8, 5).toISOString()
    expect(formatDate('uz', iso)).toBe('9-dek, 2026')
    expect(formatDate('uz', iso, true)).toBe('9-dek, 2026, 08:05')
  })
  it('labels chart days and months', () => {
    expect(formatChartDate('uz', '2026-01-05')).toBe('5-yan')
    expect(formatChartDate('uz', '2026-12')).toBe('dek 26')
  })
  it('groups digits with a no-break space', () => {
    expect(formatNumber(195000)).toMatch(/^195[\u00a0\u202f]000$/)
  })
})
