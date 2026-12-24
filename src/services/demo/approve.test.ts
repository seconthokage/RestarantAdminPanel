import { expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const mem = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() },
    configurable: true,
  })
  Object.defineProperty(globalThis, 'location', { value: { origin: 'https://nexora.test' }, configurable: true })
})

import { useSession } from '@/stores/session'
import { demoApi as api } from './api'
import { DEMO } from './seed'
import { useDemoStore } from './store'

it('approve returns an owner link that the invitee can accept', async () => {
  useSession.setState({ user: DEMO.superAdmin })
  const [app] = (await api.listApplications({ status: 'pending' })).items
  const r = await api.approveApplication(app.id)
  expect(r.invitation).toMatchObject({ email: app.email, role: 'restaurant_owner', restaurant_id: r.restaurant.id, status: 'pending' })
  const token = new URL(r.inviteUrl).searchParams.get('token')!
  expect(await api.acceptInvitation({ token, fullName: app.owner_name, password: 'Parol12345' })).toBe('accepted')
  const members = useDemoStore.getState().db.members.filter((m) => m.restaurant_id === r.restaurant.id)
  expect(members).toMatchObject([{ role: 'restaurant_owner', status: 'active' }])
})
