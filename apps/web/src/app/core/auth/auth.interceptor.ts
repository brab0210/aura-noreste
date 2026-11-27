import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(authService.apiBase);
  const isAuthPublicEndpoint =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/register') ||
    req.url.includes('/auth/refresh') ||
    req.url.includes('/auth/forgot-password') ||
    req.url.includes('/auth/reset-password') ||
    req.url.includes('/auth/verify-email');

  let cloned = req;
  if (isApiRequest) {
    const token = authService.accessToken();
    cloned = req.clone({
      withCredentials: req.url.includes('/auth') ? true : req.withCredentials,
      ...(token && !isAuthPublicEndpoint
        ? { setHeaders: { Authorization: `Bearer ${token}` } }
        : {}),
    });
  }

  return next(cloned).pipe(
    catchError((error: HttpErrorResponse) => {
      if (
        error.status === 401 &&
        isApiRequest &&
        !isAuthPublicEndpoint &&
        !req.headers.has('X-Retry-Auth')
      ) {
        return authService.refreshToken().pipe(
          switchMap((res) => {
            const retried = req.clone({
              setHeaders: {
                Authorization: `Bearer ${res.accessToken}`,
                'X-Retry-Auth': 'true',
              },
              withCredentials: req.url.includes('/auth')
                ? true
                : req.withCredentials,
            });
            return next(retried);
          }),
          catchError((refreshErr) => {
            authService.clearSession();
            router.navigate(['/login']);
            return throwError(() => refreshErr);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
