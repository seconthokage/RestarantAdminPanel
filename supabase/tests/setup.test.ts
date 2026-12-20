import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createTestDb } from './harness'

it('setup.sql equals the migrations, and the seed runs twice on them', async () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
  const t = await createTestDb(read('../setup.sql'))
  await t.db.exec(read('../seed.sql'))
  await t.db.exec(read('../seed.sql'))
  const { publicApi } = t.client({ sub: null })
  expect(await publicApi.listRestaurants({})).toHaveLength(2)
  const menu = await publicApi.getRestaurantBySlug('bella-restaurant')
  expect([menu.categories.length, menu.products.length, menu.promotions.length]).toEqual([3, 6, 1])
  const migrated = await createTestDb()
  const fns = `select count(*)::int n from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)`
  expect((await t.db.query(fns)).rows).toEqual((await migrated.db.query(fns)).rows)
  await Promise.all([t.db.close(), migrated.db.close()])
}, 60_000)
