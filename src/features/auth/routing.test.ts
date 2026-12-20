import { describe, expect, it } from 'vitest'
import { homeFor, loginErrorKind, pickMembership, safeNext, whereAfterLogin } from './routing'

describe('safeNext', () => {
  it('accepts same-origin paths only', () => {
    expect(safeNext('/dashboard/orders?x=1')).toBe('/dashboard/orders?x=1')
    for (const bad of [null, undefined, '', 'dashboard', '//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/a\\b', '/a\nb']) expect(safeNext(bad)).toBeNull()
  })
})

describe('whereAfterLogin', () => {
  it('sends each role to its area', () => {
    expect(whereAfterLogin('super_admin', undefined)).toBe('/platform')
    expect(whereAfterLogin('platform_admin', 'waiter')).toBe('/platform')
    expect(whereAfterLogin('customer', 'kitchen_staff')).toBe('/kitchen')
    expect(whereAfterLogin('customer', 'restaurant_owner')).toBe('/dashboard')
    expect(whereAfterLogin('customer', 'waiter')).toBe('/dashboard')
  })
  it('returns null for an account without a role', () => {
    expect(homeFor('customer', undefined)).toBeNull()
    expect(whereAfterLogin('customer', undefined, '/dashboard')).toBeNull()
  })
  it('honours next only inside the own area', () => {
    expect(whereAfterLogin('customer', 'restaurant_owner', '/dashboard/orders')).toBe('/dashboard/orders')
    expect(whereAfterLogin('customer', 'restaurant_owner', '/platform')).toBe('/dashboard')
    expect(whereAfterLogin('customer', 'restaurant_owner', '/dashboardx')).toBe('/dashboard')
    expect(whereAfterLogin('super_admin', undefined, '//evil.com')).toBe('/platform')
    expect(whereAfterLogin('super_admin', undefined, '/platform/users')).toBe('/platform/users')
  })
})

describe('pickMembership', () => {
  const ms = [{ restaurantId: 'a' }, { restaurantId: 'b' }]
  it('keeps the saved restaurant while valid, else the first', () => {
    expect(pickMembership(ms, 'b')?.restaurantId).toBe('b')
    expect(pickMembership(ms, 'gone')?.restaurantId).toBe('a')
    expect(pickMembership(ms, undefined)?.restaurantId).toBe('a')
    expect(pickMembership([], 'a')).toBeUndefined()
  })
})

describe('loginErrorKind', () => {
  it('never distinguishes unknown accounts from wrong passwords', () => {
    expect(loginErrorKind({ code: 'invalid_credentials', status: 400 })).toBe('wrong')
    expect(loginErrorKind({ code: 'user_not_found' })).toBe('wrong')
    expect(loginErrorKind({ code: 'user_banned' })).toBe('wrong')
  })
  it('detects unconfirmed email, rate limits and unknown failures', () => {
    expect(loginErrorKind({ code: 'email_not_confirmed', status: 400 })).toBe('unconfirmed')
    expect(loginErrorKind({ status: 429 })).toBe('rate')
    expect(loginErrorKind({ code: 'over_request_rate_limit' })).toBe('rate')
    expect(loginErrorKind({ name: 'AuthRetryableFetchError', status: 0 })).toBe('failed')
  })
})
