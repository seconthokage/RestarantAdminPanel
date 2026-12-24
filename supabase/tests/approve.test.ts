// Approving an application hands back the owner's invite link; accepting it makes the invitee the restaurant owner.
import { expect, it } from 'vitest'
import { createTestDb } from './harness'

it('approve returns a one-time owner link that works', async () => {
  const t = await createTestDb()
  const root = { sub: await t.addUser('root@nexora.uz', 'Bosh Admin') }
  await t.db.query(`select private.bootstrap_super_admin('root@nexora.uz')`)
  const email = 'ega@x.uz'
  await t.client({ sub: null }, email).api.submitApplication({ restaurant_name: 'Yangi Oshxona', owner_name: 'Ega Bir', email, phone: '+998901112233', city: 'Toshkent', address: 'Amir Temur 1', category: 'Milliy', message: '' })
  const { api } = t.client(root)
  const [app] = (await api.listApplications({ status: 'pending' })).items

  const r = await api.approveApplication(app.id)
  expect(r.restaurant).toMatchObject({ name: 'Yangi Oshxona', slug: 'yangi-oshxona' })
  expect(r.invitation).toMatchObject({ email, role: 'restaurant_owner', restaurant_id: r.restaurant.id, restaurant_name: 'Yangi Oshxona', status: 'pending' })
  expect(r.invitation).not.toHaveProperty('token_hash')
  const token = new URL(r.inviteUrl).searchParams.get('token')!
  expect(token).toMatch(/^[0-9a-f]{64}$/)
  await expect(api.approveApplication(app.id)).rejects.toMatchObject({ code: 'not_pending' })

  const owner = t.client({ sub: await t.addUser(email, 'Ega Bir') })
  expect(await owner.api.acceptInvitation({ token, fullName: 'Ega Bir', password: 'Parol12345' })).toBe('accepted')
  expect((await owner.api.getMyPermissions()).memberships).toMatchObject([{ restaurantId: r.restaurant.id, role: 'restaurant_owner' }])
  await t.db.close()
}, 60_000)
