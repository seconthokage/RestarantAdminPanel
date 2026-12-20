import { describe, expect, it } from 'vitest'
import type { OpeningHours } from '@/types/db'
import { nextOpening } from './hours'

const day = { open: '10:00', close: '22:00', closed: false }
const hours: OpeningHours = { mon: day, tue: day, wed: day, thu: day, fri: day, sat: { ...day, closed: true }, sun: day }
// 2026-01-05 is a Monday. Local = UTC+5.
const at = (h: number, m = 0) => Date.UTC(2026, 0, 5, h - 5, m)

describe('nextOpening', () => {
  it('opens later today before opening time', () => expect(nextOpening(hours, at(8))).toEqual({ dayOffset: 0, weekday: 'mon', time: '10:00' }))
  it('opens tomorrow after closing', () => expect(nextOpening(hours, at(23))).toMatchObject({ dayOffset: 1, weekday: 'tue' }))
  it('skips closed days', () => expect(nextOpening({ ...hours, tue: { ...day, closed: true } }, at(23))).toMatchObject({ dayOffset: 2, weekday: 'wed' }))
  it('returns null when always closed', () => {
    const shut = Object.fromEntries(Object.keys(hours).map((k) => [k, { ...day, closed: true }])) as OpeningHours
    expect(nextOpening(shut, at(8))).toBeNull()
  })
})
