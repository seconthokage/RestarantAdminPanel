import { demoApi } from './demo/api'
import { ordersApi as demoOrdersApi } from './demo/orders-api'
import { publicApi as demoPublicApi } from './demo/public-api'
import { restaurantApi as demoRestaurantApi } from './demo/restaurant'
import { isDemoMode } from './mode'
import { createApis } from './supabase/adapter'
import { createBackend } from './supabase/client'

export { isDemoMode } from './mode'

const impl = isDemoMode
  ? { api: demoApi, restaurantApi: demoRestaurantApi, ordersApi: demoOrdersApi, publicApi: demoPublicApi }
  : createApis(createBackend())

export const { api, restaurantApi, ordersApi, publicApi } = impl
