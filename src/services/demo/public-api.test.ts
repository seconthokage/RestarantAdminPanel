import { beforeEach, describe, expect, it } from 'vitest'
import { RuleError } from '../errors'
import { publicApi } from './public-api'
import { useDemoStore } from './store'

const db = () => useDemoStore.getState().db
const setDb = useDemoStore.getState().setDb
const setStatus = (slug: string, status: 'pending' | 'suspended') =>
  setDb((d) => ({ ...d, restaurants: d.restaurants.map((r) => (r.slug === slug ? { ...r, status } : r)) }))
const PRIVATE = ['owner_id', 'plan_id', 'email', 'notifications', 'status', 'created_by', 'token', 'token_hash']

beforeEach(() => useDemoStore.getState().reset())

describe('public listing', () => {
  it('lists only active restaurants', async () => {
    const [a, b] = db().restaurants
    setStatus(a.slug, 'suspended')
    setStatus(b.slug, 'pending')
    const slugs = (await publicApi.listRestaurants({})).map((r) => r.slug)
    expect(slugs).not.toContain(a.slug)
    expect(slugs).not.toContain(b.slug)
    expect(slugs.length).toBe(db().restaurants.filter((r) => r.status === 'active').length)
    const home = await publicApi.getHome()
    expect(home.featured.map((r) => r.slug)).not.toContain(a.slug)
    expect(home.popularDishes.map((x) => x.restaurant_slug)).not.toContain(a.slug)
  })

  it('hides suspended and pending restaurants from getRestaurantBySlug', async () => {
    const [a, b] = db().restaurants
    setStatus(a.slug, 'suspended')
    setStatus(b.slug, 'pending')
    await expect(publicApi.getRestaurantBySlug(a.slug)).rejects.toBeInstanceOf(RuleError)
    await expect(publicApi.getRestaurantBySlug(b.slug)).rejects.toMatchObject({ code: 'restaurant_not_found' })
  })

  it('never exposes unavailable products', async () => {
    const r = db().restaurants[0]
    setDb((d) => ({ ...d, products: d.products.map((p) => (p.restaurant_id === r.id ? { ...p, is_available: false } : p)) }))
    expect((await publicApi.getRestaurantBySlug(r.slug)).products).toHaveLength(0)
    const home = await publicApi.getHome()
    expect(home.popularDishes.every((x) => x.restaurant_slug !== r.slug)).toBe(true)
    const ids = new Set(db().products.filter((p) => !p.is_available).map((p) => p.id))
    expect(home.popularDishes.some((x) => ids.has(x.id))).toBe(false)
  })

  it('filters by search, category and sorts by name', async () => {
    const first = (await publicApi.listRestaurants({}))[0]
    const found = await publicApi.listRestaurants({ search: first.name.slice(0, 4).toUpperCase() })
    expect(found.some((r) => r.slug === first.slug)).toBe(true)
    const cat = await publicApi.listRestaurants({ category: first.category })
    expect(cat.length).toBeGreaterThan(0)
    expect(cat.every((r) => r.category === first.category)).toBe(true)
    const names = (await publicApi.listRestaurants({ sort: 'name' })).map((r) => r.name)
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)))
  })

  it('openNow matches is_open', async () => {
    const open = await publicApi.listRestaurants({ openNow: true })
    expect(open.every((r) => r.is_open)).toBe(true)
  })

  it('returns no private keys', async () => {
    const r = db().restaurants[0]
    const menu = await publicApi.getRestaurantBySlug(r.slug)
    const payload = JSON.stringify([await publicApi.listRestaurants({}), await publicApi.getHome(), menu])
    for (const k of PRIVATE) expect(payload).not.toContain(`"${k}"`)
    expect(payload).not.toContain(r.owner_id)
    expect(payload).not.toContain(r.email)
    const keys = Object.keys((await publicApi.listRestaurants({}))[0])
    expect(keys).not.toContain('id')
    expect(menu.restaurant.is_open).toBeTypeOf('boolean')
    expect(menu.restaurant.today_hours).toBeDefined()
  })
})
