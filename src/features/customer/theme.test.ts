import { describe, expect, it } from 'vitest'
import { contrastRatio } from '@/lib/color'
import { restaurantTheme } from './theme'

describe('restaurantTheme', () => {
  it.each(['#2F7D4F', '#C9A227', '#3A3F4A', '#D08A2E', '#2F855A', '#B7791F', '#1D4ED8', '#FFFFFF', '#000000'])('keeps text readable for %s', (c) => {
    const t = restaurantTheme(c, '#F8F6F0')
    expect(contrastRatio(t.primary, t.primaryText)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(t.ink, t.background)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(t.ink, t.card)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(t.foreground, t.background)).toBeGreaterThanOrEqual(7)
  })
  it('keeps a dark secondary color as the page, and tints espresso for light or invalid ones', () => {
    expect(restaurantTheme('#2F7D4F', '#101010').background).toBe('#101010')
    expect(restaurantTheme('#2F7D4F', '#F8F6F0').background).toBe(restaurantTheme('#2F7D4F', 'nope').background)
  })
})
