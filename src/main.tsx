import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { Providers } from '@/app/providers'
import { initAuth } from '@/features/auth/init'
import { router } from '@/routes/router'
import '@/index.css'
import { useLocaleStore } from '@/stores/locale'

initAuth()
document.documentElement.lang = useLocaleStore.getState().locale

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
)
