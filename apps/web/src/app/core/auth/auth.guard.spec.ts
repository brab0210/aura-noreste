import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { UserProfile } from './auth.models';
import { makeUser } from '../../testing/fixtures';

class FakeAuth {
  readonly initialized = signal(true);
  readonly user = signal<UserProfile | null>(null);
  readonly isAuthenticated = () => this.user() !== null;
  restoreSession = jasmine.createSpy('restoreSession').and.resolveTo();
}

describe('guards', () => {
  let auth: FakeAuth;
  let router: Router;

  beforeEach(() => {
    auth = new FakeAuth();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    router = TestBed.inject(Router);
  });

  const run = (guard: typeof authGuard, url = '/checkout') =>
    TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree>;

  const serialize = (result: boolean | UrlTree) =>
    typeof result === 'boolean' ? result : router.serializeUrl(result);

  it('authGuard redirige al login con returnUrl', async () => {
    expect(serialize(await run(authGuard))).toBe('/login?returnUrl=%2Fcheckout');
  });

  it('authGuard restaura la sesión antes de decidir', async () => {
    auth.initialized.set(false);
    auth.restoreSession.and.callFake(async () => auth.user.set(makeUser()));
    expect(await run(authGuard)).toBeTrue();
    expect(auth.restoreSession).toHaveBeenCalled();
  });

  it('adminGuard rechaza clientes y deja pasar admins', async () => {
    auth.user.set(makeUser({ role: 'CUSTOMER' }));
    expect(serialize(await run(adminGuard, '/admin'))).toBe('/');
    auth.user.set(makeUser({ role: 'ADMIN' }));
    expect(await run(adminGuard, '/admin')).toBeTrue();
  });

  it('guestGuard manda a la cuenta si ya hay sesión', async () => {
    expect(await run(guestGuard)).toBeTrue();
    auth.user.set(makeUser());
    expect(serialize(await run(guestGuard))).toBe('/account');
  });
});
