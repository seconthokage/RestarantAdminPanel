// Restaurant application (public form). Shared by the form and, re-validated, by the service layer. `m` maps an error code to a message.
import { z } from 'zod'
import type { SchemaMsg } from '@/features/administrators/schemas'
import { PHONE_RE } from '@/features/restaurant/schemas'

export const applicationSchema = (m: SchemaMsg) =>
  z.object({
    restaurant_name: z.string().trim().min(2, m('restaurantName')).max(60, m('restaurantName')),
    owner_name: z.string().trim().min(2, m('ownerName')).max(80, m('ownerName')),
    email: z.string().trim().toLowerCase().min(1, m('emailInvalid')).max(160, m('emailInvalid')).pipe(z.email(m('emailInvalid'))),
    phone: z.string().trim().regex(PHONE_RE, m('phoneInvalid')),
    city: z.string().trim().min(2, m('cityLength')).max(60, m('cityLength')),
    address: z.string().trim().max(130, m('addressLong')),
    category: z.string().trim().min(2, m('categoryLength')).max(60, m('categoryLength')),
    message: z.string().trim().max(500, m('messageLong')),
  })
