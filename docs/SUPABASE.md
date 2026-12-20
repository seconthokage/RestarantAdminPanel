# Supabase'ni ulash

Baza qoidalari `supabase/migrations/` da. Brauzer jadvallarga toʻgʻridan-toʻgʻri yoza olmaydi: har bir oʻzgarish ruxsatni oʻzi tekshiradigan funksiya orqali oʻtadi, oʻqish esa RLS bilan cheklangan.

## Bir martalik sozlash

1. **Bazani yaratish.** Supabase → SQL Editor → New query. `supabase/setup.sql` faylini toʻliq joylab, Run bosing. Hammasi bitta tranzaksiya: xato chiqsa, hech narsa yaratilmaydi. Faqat boʻsh loyiha uchun.
2. **Demo restoranlar (ixtiyoriy).** Xuddi shunday `supabase/seed.sql` ni ishga tushiring.
3. **Email tasdiqlash.** Authentication → Sign In / Providers → Email → **Confirm email** ni yoqing. Bu oʻchiq boʻlsa, taklif havolasini olgan odam birovning emaili bilan hisob ochib, taklifni qabul qila oladi.
4. **Manzillar.** Authentication → URL Configuration: Site URL `http://localhost:5173`, Redirect URLs `http://localhost:5173/**`. Sayt joylangach, haqiqiy domenni ham qoʻshing.
5. **Super Admin.** Authentication → Users → Add user: email va kuchli parol, "Auto Confirm User" yoqilgan. Keyin SQL Editor'da (emailni almashtiring):
   ```sql
   select private.bootstrap_super_admin('siz@example.com');
   ```
   Bu faqat bir marta ishlaydi va brauzerdan chaqirib boʻlmaydi.
6. **Ilovani ulash.** `.env.live.local` faylida `VITE_DATA_MODE=supabase`, `VITE_SUPABASE_URL` va `VITE_SUPABASE_ANON_KEY` boʻlsin, keyin `npm run dev:live`. `npm run dev` demo rejimda qoladi.

`service_role` / `secret` kalitni hech qachon `VITE_` oʻzgaruvchisiga, gitga yoki chatga qoʻymang. Ilovaga faqat `publishable` (anon) kalit kerak.

## Bilib qoʻying

- Supabase'ning oʻz email xizmati juda cheklangan (sinov uchun). Haqiqiy foydalanuvchilar uchun Authentication → Emails → SMTP Settings'da oʻz SMTP'ingizni ulang.
- Taklifnoma havolasi emailga avtomatik yuborilmaydi: administrator uni nusxalab yuboradi. Ariza tasdiqlangach, egasining havolasi Administratorlar → Taklifnomalar → Qayta yuborish orqali olinadi.
- Onlayn toʻlov ulanmagan: `payments` jadvali faqat naqd toʻlovni yuritadi.

## Oʻzgartirish va test

Migratsiyalarni oʻzgartirgach: `npm run db:sql` (setup.sql ni yangilaydi) va `npx vitest run supabase`. Testlar haqiqiy migratsiyalarni kompyuter ichidagi Postgres'da (PGlite) ishga tushiradi, Supabase'ga ulanmaydi. Ishlab turgan bazaga setup.sql ni qayta joylamang: yangi migratsiya faylini yozing va faqat oʻshani ishga tushiring.
