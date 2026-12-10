import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, firstValueFrom, map, of, tap } from 'rxjs';
import {
  Address,
  AuthResponse,
  MessageResponse,
  UserProfile,
} from './auth.models';
import { API_BASE } from '../api-base';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  readonly apiBase = API_BASE;

  // Access token únicamente en memoria (nunca en localStorage)
  private readonly _accessToken = signal<string | null>(null);
  private readonly _user = signal<UserProfile | null>(null);
  private readonly _initialized = signal<boolean>(false);

  readonly accessToken = this._accessToken.asReadonly();
  readonly user = this._user.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly isAuthenticated = computed(
    () => Boolean(this._accessToken()) && Boolean(this._user()),
  );

  constructor(private readonly http: HttpClient) {}

  async restoreSession(): Promise<void> {
    if (this._initialized()) return;
    try {
      await firstValueFrom(
        this.refreshToken().pipe(catchError(() => of(null))),
      );
    } finally {
      this._initialized.set(true);
    }
  }

  login(payload: {
    email: string;
    password: string;
    keepSignedIn?: boolean;
  }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiBase}/auth/login`, payload, {
        withCredentials: true,
      })
      .pipe(tap((res) => this.setSession(res)));
  }

  register(payload: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${this.apiBase}/auth/register`,
      payload,
    );
  }

  verifyEmail(token: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${this.apiBase}/auth/verify-email`,
      { token },
    );
  }

  forgotPassword(email: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${this.apiBase}/auth/forgot-password`,
      { email },
    );
  }

  resetPassword(
    token: string,
    newPassword: string,
  ): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${this.apiBase}/auth/reset-password`,
      { token, newPassword },
    );
  }

  refreshToken(): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(
        `${this.apiBase}/auth/refresh`,
        {},
        { withCredentials: true },
      )
      .pipe(tap((res) => this.setSession(res)));
  }

  logout(): Observable<void> {
    return this.http
      .post<void>(
        `${this.apiBase}/auth/logout`,
        {},
        { withCredentials: true },
      )
      .pipe(
        catchError(() => of(void 0)),
        tap(() => this.clearSession()),
      );
  }

  loadProfile(): Observable<UserProfile> {
    return this.http
      .get<UserProfile>(`${this.apiBase}/users/me`)
      .pipe(tap((profile) => this._user.set(profile)));
  }

  updateProfile(payload: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    avatarUrl?: string;
    completeOnboarding?: boolean;
  }): Observable<UserProfile> {
    return this.http
      .patch<UserProfile>(`${this.apiBase}/users/me`, payload)
      .pipe(tap((profile) => this._user.set(profile)));
  }

  sendPhoneOtp(phone: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(
      `${this.apiBase}/auth/phone/send-otp`,
      { phone },
    );
  }

  verifyPhoneOtp(code: string): Observable<MessageResponse> {
    return this.http
      .post<MessageResponse>(`${this.apiBase}/auth/phone/verify-otp`, { code })
      .pipe(
        tap(() => {
          const current = this._user();
          if (current) {
            this._user.set({ ...current, isPhoneVerified: true });
          }
        }),
      );
  }

  createAddress(payload: Omit<Address, 'id'>): Observable<Address> {
    return this.http
      .post<Address>(`${this.apiBase}/users/me/addresses`, payload)
      .pipe(
        tap((addr) => {
          const current = this._user();
          if (current) {
            const others = addr.isDefault
              ? current.addresses.map((a) => ({ ...a, isDefault: false }))
              : current.addresses;
            this._user.set({ ...current, addresses: [addr, ...others] });
          }
        }),
      );
  }

  deleteAddress(addressId: string): Observable<void> {
    return this.http
      .delete<void>(`${this.apiBase}/users/me/addresses/${addressId}`)
      .pipe(
        map(() => void 0),
        tap(() => {
          const current = this._user();
          if (current) {
            this._user.set({
              ...current,
              addresses: current.addresses.filter((a) => a.id !== addressId),
            });
          }
        }),
      );
  }

  startOAuth(provider: 'google' | 'github'): void {
    window.location.href = `${this.apiBase}/auth/${provider}`;
  }

  clearSession(): void {
    this._accessToken.set(null);
    this._user.set(null);
  }

  private setSession(res: AuthResponse): void {
    this._accessToken.set(res.accessToken);
    this._user.set(res.user);
  }
}
