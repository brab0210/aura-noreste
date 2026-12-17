export interface Address {
  id: string;
  label: string;
  street: string;
  number: string;
  apartment?: string | null;
  city: string;
  province: string;
  postalCode: string;
  isDefault: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  phone: string | null;
  role: 'CUSTOMER' | 'ADMIN';
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  needsOnboarding: boolean;
  hasPassword: boolean;
  oauthProviders: string[];
  addresses: Address[];
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}

export interface MessageResponse {
  message: string;
  devVerificationToken?: string;
  devResetToken?: string;
  devOtpCode?: string;
  channel?: string;
}
