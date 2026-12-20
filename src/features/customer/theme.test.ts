import { describe, expect, it } from 'vitest'
import { contrastRatio } from '@/lib/color'
import { restaurantTheme } from './theme'

describe('restaurantTheme', () => {
  it.each(['#2F7D4F', '#C9A227', '#3A3F4A', '#D08A2E', '#FFFFFF', '#000000'])('keeps text readable for %s', (c) => {
    const t = restaurantTheme(c, '#F8F6F0')
    expect(contrastRatio(t.primary, t.primaryText)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(t.ink, t.background)).toBeGreaterThanOrEqual(4.5)
  })
  it('falls back to paper for dark or invalid secondary colors', () => {
    expect(restaurantTheme('#2F7D4F', '#101010').background).toBe('#F8F6F0')
    expect(restaurantTheme('#2F7D4F', 'nope').background).toBe('#F8F6F0')
  })
})
