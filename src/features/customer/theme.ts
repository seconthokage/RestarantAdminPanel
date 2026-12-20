import type { CSSProperties } from 'react'
import { contrastRatio, HEX_RE } from '@/lib/color'

const INK = '#242424'
const PAPER = '#F8F6F0'
const WHITE = '#FFFFFF'
const DEFAULT_PRIMARY = '#263C2D'

/** Most readable of dark/light text on a background (always >= 4.5:1 for these two). */
export const readableOn = (bg: string) => (contrastRatio(bg, INK) >= contrastRatio(bg, WHITE) ? INK : WHITE)

export interface RestaurantTheme { primary: string; primaryText: string; background: string; foreground: string; ink: string }

/**
 * Restaurant's own colors, made safe: the page background is the restaurant's secondary color only when dark text is readable
 * on it (>= 7:1), buttons use the primary color with a computed text color, and headings use the primary color only when it
 * reads on the page background (>= 4.5:1), otherwise plain ink.
 */
export function restaurantTheme(primary: string, secondary: string): RestaurantTheme {
  const p = HEX_RE.test(primary) ? primary : DEFAULT_PRIMARY
  const background = HEX_RE.test(secondary) && contrastRatio(secondary, INK) >= 7 ? secondary : PAPER
  return { primary: p, primaryText: readableOn(p), background, foreground: INK, ink: contrastRatio(p, background) >= 4.5 ? p : INK }
}

export function themeStyle(primary: string, secondary: string): CSSProperties {
  const t = restaurantTheme(primary, secondary)
  return {
    '--primary': t.primary, '--primary-foreground': t.primaryText, '--ring': contrastRatio(t.primary, t.background) >= 3 ? t.primary : INK,
    '--background': t.background, '--foreground': t.foreground, '--brand-ink': t.ink,
  } as CSSProperties
}
