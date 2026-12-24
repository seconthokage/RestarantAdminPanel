import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createTestDb } from './harness'

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

it('accepts app photos and bucket paths, rejects external URLs, and the migration can be pasted again', async () => {
  const t = await createTestDb()
  const migration = read('../migrations/20261224000002_food_images.sql')
  await t.db.exec(migration) // no rows yet
  await t.db.exec(read('../seed.sql'))
  const one = async (sql: string) => (await t.db.query<{ v: string }>(sql)).rows[0].v

  // Rows from before the photos: the migration fills only the empty fields.
  await t.db.exec(`update public.products set image_url = null; update public.restaurants set cover_image_url = null`)
  await t.db.exec(migration)
  expect(await one(`select count(*)::text v from public.products where image_url is null`)).toBe('0')
  expect(await one(`select count(*)::text v from public.restaurants where cover_image_url is null`)).toBe('0')

  const set = (table: string, column: string, value: string) => t.db.query(`update public.${table} set ${column} = $1`, [value])
  for (const [table, column] of [['products', 'image_url'], ['restaurants', 'cover_image_url'], ['restaurants', 'logo_url']]) {
    await expect(set(table, column, '/food/dishes/palov.webp')).resolves.toBeDefined()
    for (const bad of ['https://evil.example/x.webp', '/food/dishes/../x.webp', '//evil.example/food/dishes/x.webp']) {
      await expect(set(table, column, bad)).rejects.toThrow(/check constraint/)
    }
  }
  await t.db.exec(`update public.products set image_url = 'restaurants/' || restaurant_id || '/products/abcdef123456.webp?v=1'`)
  await t.db.exec(`update public.restaurants set cover_image_url = 'restaurants/' || id || '/cover.webp', logo_url = 'restaurants/' || id || '/logo.webp?v=2'`)
  await t.db.close()
}, 60_000)
