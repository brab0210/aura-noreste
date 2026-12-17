import { AuthResponse, UserProfile } from '../core/auth/auth.models';

export function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u1',
    email: 'ana@test.dev',
    firstName: 'Ana',
    lastName: 'Pérez',
    avatarUrl: null,
    phone: null,
    role: 'CUSTOMER',
    isEmailVerified: true,
    isPhoneVerified: false,
    needsOnboarding: false,
    hasPassword: true,
    oauthProviders: [],
    addresses: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeAuth(overrides: Partial<UserProfile> = {}, token = 'tok-1'): AuthResponse {
  return { accessToken: token, user: makeUser(overrides) };
}
