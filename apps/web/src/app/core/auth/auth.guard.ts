import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.initialized()) {
    await authService.restoreSession();
  }

  if (authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Sólo oculta la UI: el permiso real lo exige la API en cada endpoint. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.initialized()) {
    await authService.restoreSession();
  }

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  return authService.user()?.role === 'ADMIN' || router.createUrlTree(['/']);
};

export const guestGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.initialized()) {
    await authService.restoreSession();
  }

  if (!authService.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(['/account']);
};
