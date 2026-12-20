import { useEffect, useRef, useState } from 'react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'

export const sectionId = (id: string) => `cat-${id}`
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Sticky category navigation: scrolls to a section and marks the one currently in view. */
export function MenuNav({ items }: { items: { id: string; name: string }[] }) {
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
    <nav aria-label={t('c.rest.sections')} className="sticky top-0 z-20 -mx-4 bg-background/95 px-4 py-2">
      <div ref={navRef} className="flex gap-1.5 overflow-x-auto">
        {items.map((i) => (
          <a key={i.id} href={`#${sectionId(i.id)}`} aria-current={current === i.id ? 'true' : undefined}
            onClick={(e) => {
              e.preventDefault()
              setCurrent(i.id)
              document.getElementById(sectionId(i.id))?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' })
            }}
            className={cn('flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium', current === i.id ? 'bg-primary font-semibold text-primary-foreground' : 'text-muted-foreground hover:bg-tint hover:text-foreground')}>
            {i.name}
          </a>
        ))}
      </div>
    </nav>
  )
}
