import { describe, expect, it } from 'vitest'
import { SEED } from './seed'
import { withPhotos } from './store'

describe('withPhotos (demo db v5 -> v6)', () => {
  it('fills missing pictures and keeps the ones a user set', () => {
    const db = structuredClone(SEED)
    db.products[0].image_url = null
    db.products[1].image_url = 'restaurants/x/products/mine.webp'
    db.restaurants[0].cover_image_url = null
    const out = withPhotos(db)
    expect(out.products[0].image_url).toBe(SEED.products[0].image_url)
    expect(out.products[1].image_url).toBe('restaurants/x/products/mine.webp')
    expect(out.restaurants[0].cover_image_url).toBe(SEED.restaurants[0].cover_image_url)
    expect(out.orders).toBe(db.orders)
  })
})
