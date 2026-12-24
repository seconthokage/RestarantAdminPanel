import { useEffect, useRef, useState } from 'react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'

export const sectionId = (id: string) => `cat-${id}`
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Sticky category navigation: scrolls to a section and marks the one currently in view. */
export function MenuNav({ items }: { items: { id: string; name: string; image?: string | null }[] }) {
  const { t } = useT()
  const [current, setCurrent] = useState(items[0]?.id ?? '')
  const navRef = useRef<HTMLDivElement>(null)
  const key = items.map((i) => i.id).join(',')

  useEffect(() => {
    const ids = key ? key.split(',') : []
    setCurrent((c) => (ids.includes(c) ? c : ids[0] ?? ''))
    const els = ids.map((id) => document.getElementById(sectionId(id))).filter((e): e is HTMLElement => !!e)
    if (!els.length || typeof IntersectionObserver === 'undefined') return
    const visible = new Set<string>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = e.target.id.slice(4)
        if (e.isIntersecting) visible.add(id)
        else visible.delete(id)
      }
      const first = ids.find((i) => visible.has(i))
      if (first) setCurrent(first)
    }, { rootMargin: '-110px 0px -65% 0px' })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [key])

  // Keep the active link visible inside the horizontally scrollable bar (never scrolls the page).
  useEffect(() => {
    const bar = navRef.current
    const el = bar?.querySelector<HTMLElement>('[aria-current="true"]')
    if (bar && el) bar.scrollTo({ left: el.offsetLeft - bar.clientWidth / 2 + el.clientWidth / 2, behavior: reduced() ? 'auto' : 'smooth' })
  }, [current])

  if (items.length === 0) return null
  return (
    <nav aria-label={t('c.rest.sections')} className="sticky top-0 z-20 -mx-4 border-b border-border bg-background px-4 py-3 sm:-mx-8 sm:px-8">
      <div ref={navRef} className="flex gap-2 overflow-x-auto py-0.5">
        {items.map((i) => (
          <a key={i.id} href={`#${sectionId(i.id)}`} aria-current={current === i.id ? 'true' : undefined}
            onClick={(e) => {
              e.preventDefault()
              setCurrent(i.id)
              document.getElementById(sectionId(i.id))?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' })
            }}
            className={cn('flex min-h-12 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full py-1.5 pr-5 text-sm font-semibold', i.image ? 'pl-1.5' : 'pl-5', current === i.id ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-tint')}>
            {i.image && <img src={i.image} alt="" width={36} height={36} loading="lazy" className="size-9 rounded-full object-cover" />}
            {i.name}
          </a>
        ))}
      </div>
    </nav>
  )
}
