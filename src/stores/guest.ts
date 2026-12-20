import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface GuestProfile { name: string; phone: string; address: string }

interface GuestState extends GuestProfile {
  save: (p: Partial<GuestProfile>) => void
  clear: () => void
}
const blank: GuestProfile = { name: '', phone: '', address: '' }

/** Guest details kept on this device only, used to prefill checkout. */
export const useGuestStore = create<GuestState>()(
  persist(
    (set) => ({ ...blank, save: (p) => set(p), clear: () => set(blank) }),
    { name: 'nexora-guest', version: 1, partialize: ({ name, phone, address }) => ({ name, phone, address }) },
  ),
)
