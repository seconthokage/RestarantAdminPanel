import { lazy, Suspense, type ComponentType } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { CustomerLayout } from '@/components/layout/CustomerLayout'
import { KitchenLayout } from '@/components/layout/KitchenLayout'
import { RestaurantLayout } from '@/components/layout/RestaurantLayout'
import { SuperAdminLayout } from '@/components/layout/SuperAdminLayout'
import { Skeleton } from '@/components/ui/skeleton'
import type { TKey } from '@/lib/i18n'
import type { PlatformPermission } from '@/features/administrators/permissions'
import type { RestaurantPermission } from '@/features/administrators/permissions'
import { isDemoMode } from '@/services/mode'
import { RequireAuth, RequirePermission, RequirePlatformRole, RequireRestaurantPerm, RequireRestaurantRole } from './guards'

const page = (load: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(load)
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <C />
    </Suspense>
  )
}
const named = (load: () => Promise<Record<string, ComponentType>>, name: string) => page(() => load().then((m) => ({ default: m[name] })))

const guarded = (perm: PlatformPermission, path: string, titleKey: TKey, load: () => Promise<{ default: ComponentType }>): RouteObject => ({
  path, handle: { titleKey }, element: <RequirePermission perm={perm} />, children: [{ index: true, element: page(load) }],
})

const platformRoutes: RouteObject[] = [
  { index: true, handle: { titleKey: 'nav.overview' }, element: page(() => import('@/pages/super-admin/OverviewPage')) },
  {
    path: 'restaurants',
    handle: { titleKey: 'nav.restaurants' },
    element: <RequirePermission perm="restaurants.view" />,
    children: [
      { index: true, element: page(() => import('@/pages/super-admin/RestaurantsPage')) },
      { path: ':id', handle: { titleKey: 'nav.restaurantDetail' }, element: page(() => import('@/pages/super-admin/RestaurantDetailPage')) },
    ],
  },
  guarded('applications.review', 'applications', 'nav.applications', () => import('@/pages/super-admin/ApplicationsPage')),
  guarded('admins.view', 'admins', 'nav.admins', () => import('@/pages/super-admin/AdminsPage')),
  guarded('users.view', 'users', 'nav.users', () => import('@/pages/super-admin/UsersPage')),
  guarded('subscriptions.view', 'subscriptions', 'nav.subscriptions', () => import('@/pages/super-admin/SubscriptionsPage')),
  guarded('analytics.view', 'revenue', 'nav.revenue', () => import('@/pages/super-admin/RevenuePage')),
  guarded('analytics.view', 'analytics', 'nav.analytics', () => import('@/pages/super-admin/AnalyticsPage')),
  guarded('activity.view', 'activity', 'nav.activity', () => import('@/pages/super-admin/ActivityPage')),
  guarded('notifications.view', 'notifications', 'nav.notifications', () => import('@/pages/super-admin/NotificationsPage')),
  guarded('settings.manage', 'settings', 'nav.settings', () => import('@/pages/super-admin/SettingsPage')),
]

const kitchen = () => import('@/pages/restaurant-admin/KitchenScreenPage')
const ga = (perms: RestaurantPermission[], path: string, titleKey: TKey, load: () => Promise<{ default: ComponentType }>): RouteObject => ({
  path, handle: { titleKey }, element: <RequireRestaurantPerm perms={perms} />, children: [{ index: true, element: page(load) }],
})
const dashboardRoutes: RouteObject[] = [
  {
    element: <RequireRestaurantPerm perms={['orders.view', 'analytics.view']} />,
    children: [{ index: true, handle: { titleKey: 'rnav.dashboard' }, element: page(() => import('@/pages/restaurant-admin/DashboardPage')) }],
  },
  ga(['orders.view'], 'orders', 'rnav.orders', () => import('@/pages/restaurant-admin/OrdersPage')),
  ga(['kitchen.view'], 'kitchen', 'rnav.kitchen', kitchen),
  ga(['menu.manage'], 'menu', 'rnav.menu', () => import('@/pages/restaurant-admin/MenuPage')),
  ga(['categories.manage'], 'categories', 'rnav.categories', () => import('@/pages/restaurant-admin/CategoriesPage')),
  ga(['tables.view', 'tables.manage'], 'tables', 'rnav.tables', () => import('@/pages/restaurant-admin/TablesPage')),
  ga(['tables.view', 'tables.manage'], 'tables/print', 'rnav.tables', () => import('@/pages/restaurant-admin/TablesPrintPage')),
  ga(['staff.manage'], 'staff', 'rnav.staff', () => import('@/pages/restaurant-admin/StaffPage')),
  ga(['customers.view'], 'customers', 'rnav.customers', () => import('@/pages/restaurant-admin/CustomersPage')),
  ga(['analytics.view'], 'reports', 'rnav.reports', () => import('@/pages/restaurant-admin/ReportsPage')),
  ga(['promotions.manage'], 'promotions', 'rnav.promotions', () => import('@/pages/restaurant-admin/PromotionsPage')),
  ga(['settings.manage', 'branding.manage'], 'settings', 'rnav.settings', () => import('@/pages/restaurant-admin/SettingsPage')),
]

export const router = createBrowserRouter([
  {
    element: <CustomerLayout />,
    children: [
      { path: '/', element: page(() => import('@/pages/customer/HomePage')) },
      { path: '/restaurants', element: page(() => import('@/pages/customer/RestaurantsPage')) },
      { path: '/cart', element: page(() => import('@/pages/customer/CartPage')) },
      { path: '/checkout', element: page(() => import('@/pages/customer/CheckoutPage')) },
      { path: '/order/:orderId', element: page(() => import('@/pages/customer/OrderPage')) },
      { path: '/profile', element: page(() => import('@/pages/customer/ProfilePage')) },
      { path: '/r/:restaurantSlug', element: page(() => import('@/pages/customer/RestaurantPublicPage')) },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: page(() => import('@/pages/auth/LoginPage')) },
      { path: '/register', element: page(() => import('@/pages/auth/RegisterPage')) },
      { path: '/invite', element: page(() => import('@/pages/auth/InvitePage')) },
      { path: '/forgot-password', element: page(() => import('@/pages/auth/ForgotPasswordPage')) },
      { path: '/reset-password', element: page(() => import('@/pages/auth/ResetPasswordPage')) },
    ],
  },
  // Account security (TOTP) exists only against the real backend.
  ...(isDemoMode ? [] : [{
    element: <RequireAuth />,
    children: [{ element: <AuthLayout />, children: [{ path: '/account', element: page(() => import('@/pages/auth/AccountPage')) }] }],
  }]),
  {
    element: <RequirePlatformRole roles={['super_admin', 'platform_admin']} />,
    children: [{ path: '/platform', element: <SuperAdminLayout />, children: platformRoutes }],
  },
  {
    element: <RequireRestaurantRole roles={['restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff']} />,
    children: [{ path: '/dashboard', element: <RestaurantLayout />, children: dashboardRoutes }],
  },
  {
    element: <RequireRestaurantRole roles={['restaurant_owner', 'restaurant_manager', 'kitchen_staff']} />,
    children: [{ element: <KitchenLayout />, children: [{ path: '/kitchen', element: page(kitchen) }] }],
  },
  { path: '/403', element: named(() => import('@/pages/auth/ErrorPages'), 'ForbiddenPage') },
  { path: '*', element: named(() => import('@/pages/auth/ErrorPages'), 'NotFoundPage') },
])
