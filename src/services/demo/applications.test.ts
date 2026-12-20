import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const mem = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() },
    configurable: true,
  })
})

import { useSession } from '@/stores/session'
import { demoApi as api } from './api'
import { useDemoStore } from './store'

const db = () => useDemoStore.getState().db
const input = { restaurant_name: 'Test Oshxona', owner_name: 'Aziz Karimov', email: 'Aziz@Example.uz', phone: '+998901234567', city: 'Toshkent', address: '', category: 'Kafe', message: '' }

beforeEach(() => {
  useDemoStore.getState().reset()
  useSession.setState({ user: null })
})

describe('submitApplication (public)', () => {
  it('adds a pending application (lower-cased email) and a notification without any actor', async () => {
    const apps = db().applications.length
    const notes = db().notifications.length
    await api.submitApplication(input)
    expect(db().applications.length).toBe(apps + 1)
    expect(db().applications[0]).toMatchObject({ status: 'pending', email: 'aziz@example.uz', restaurant_name: 'Test Oshxona' })
    expect(db().notifications.length).toBe(notes + 1)
  })
  it('rejects a second pending application with the same email', async () => {
    await api.submitApplication(input)
    await expect(api.submitApplication({ ...input, restaurant_name: 'Boshqa' })).rejects.toMatchObject({ code: 'duplicate_application' })
  })
  it('validates input', async () => {
    for (const bad of [{ restaurant_name: 'x' }, { email: 'nope' }, { phone: '901234567' }, { city: '' }, { message: 'a'.repeat(501) }, { address: 'a'.repeat(131) }])
      await expect(api.submitApplication({ ...input, ...bad })).rejects.toMatchObject({ code: 'invalid_input' })
  })
})
