// Shared by the form and (re-validated) by the demo service. `m` maps an error code to a message.
import { z } from 'zod'
import type { SchemaMsg } from '@/features/administrators/schemas'

const isoDate = (m: SchemaMsg) => z.string(m('promoDates')).refine((v) => !Number.isNaN(Date.parse(v)), m('promoDates'))

export const promotionSchema = (m: SchemaMsg) =>
  z.object({
    title: z.string().trim().min(2, m('promoTitle')).max(60, m('promoTitle')),
    description: z.string().trim().max(200, m('promoDescription')),
    discount_percent: z.number(m('promoPercent')).int(m('promoPercent')).min(1, m('promoPercent')).max(90, m('promoPercent')),
    min_order: z.number(m('promoMinOrder')).int(m('promoMinOrder')).min(0, m('promoMinOrder')).max(10_000_000, m('promoMinOrder')),
    order_type: z.enum(['all', 'dine_in', 'delivery'], m('promoType')),
    starts_at: isoDate(m),
    ends_at: isoDate(m).nullable(),
    is_active: z.boolean(),
  }).refine((v) => v.ends_at === null || Date.parse(v.ends_at) > Date.parse(v.starts_at), { message: m('promoDates'), path: ['ends_at'] })
