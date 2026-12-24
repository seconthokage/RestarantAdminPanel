import type { CSSProperties } from 'react'
import { contrastRatio, HEX_RE } from '@/lib/color'

// The customer site is dark ("dasturxon at dusk"): these mirror the .theme-customer tokens in index.css.
const BASE = '#1A120E'
const CARD = '#2B1E17'
const CREAM = '#F7EAD6'
const SAFFRON = '#F2AB33'
const INK = '#20130A'
const WHITE = '#FFFFFF'

/** Most readable of dark/light text on a background. */
export const readableOn = (bg: string) => (contrastRatio(bg, INK) >= contrastRatio(bg, WHITE) ? INK : WHITE)

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** `amount` of `a` over `b`, as #RRGGBB. */
const mix = (a: string, b: string, amount: number) => {
  const to = channels(b)
  return `#${channels(a).map((v, i) => Math.round(v * amount + to[i] * (1 - amount)).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

export interface RestaurantTheme { primary: string; primaryText: string; background: string; card: string; foreground: string; ink: string }

/**
 * Restaurant's own colors, made safe on the dark site: the page is the restaurant's secondary color only when cream text is
 * readable on it (>= 7:1), otherwise espresso tinted with the primary color. The primary color is lifted towards cream until
 * it reads on both the page and its cards (>= 4.5:1), so it can be used for headings, prices and buttons.
 */
export function restaurantTheme(primary: string, secondary: string): RestaurantTheme {
  const p = HEX_RE.test(primary) ? primary : SAFFRON
  const own = HEX_RE.test(secondary) && contrastRatio(secondary, CREAM) >= 7 && contrastRatio(secondary, CARD) < 1.5
  const background = own ? secondary : mix(p, BASE, 0.09)
  const card = mix(p, CARD, 0.07)
  let lifted = p
  for (let i = 1; i <= 20 && (contrastRatio(lifted, card) < 4.5 || contrastRatio(lifted, background) < 4.5); i++) lifted = mix(CREAM, p, i / 20)
  return { primary: lifted, primaryText: readableOn(lifted), background, card, foreground: CREAM, ink: lifted }
}

export function themeStyle(primary: string, secondary: string): CSSProperties {
  const t = restaurantTheme(primary, secondary)
  return {
    '--primary': t.primary, '--primary-foreground': t.primaryText, '--ring': t.primary, '--cta': t.primary, '--cta-foreground': t.primaryText,
    '--background': t.background, '--foreground': t.foreground, '--card': t.card, '--brand-ink': t.ink,
  } as CSSProperties
}
