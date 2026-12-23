import { describe, expect, it } from 'vitest'
import { translate } from '@/lib/i18n'
import { conditionText } from './condition'

const text = (p: Parameters<typeof conditionText>[0]) => conditionText(p, (k, v) => translate('uz', k, v), (n) => `${n} soʻm`)

describe('conditionText', () => {
  it('names the scope and adds the minimum only when there is one', () => {
    expect(text({ discount_percent: 10, min_order: 0, order_type: 'all' })).toBe('Har qanday buyurtmaga 10% chegirma.')
    expect(text({ discount_percent: 15, min_order: 5000, order_type: 'delivery' })).toBe('Yetkazib beriladigan buyurtmalarga 15% chegirma. Buyurtma summasi kamida 5000 soʻm boʻlsa.')
  })
  it('is null for unusable input', () => {
    expect(text({ discount_percent: NaN, min_order: 0, order_type: 'all' })).toBeNull()
    expect(text({ discount_percent: 91, min_order: 0, order_type: 'all' })).toBeNull()
    expect(text({ discount_percent: 10, min_order: -1, order_type: 'all' })).toBeNull()
  })
})
