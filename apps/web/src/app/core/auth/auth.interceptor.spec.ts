import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { API_BASE } from '../api-base';
import { makeAuth } from '../../testing/fixtures';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);

    auth.login({ email: 'a', password: 'b' }).subscribe();
    backend.expectOne(`${API_BASE}/auth/login`).flush(makeAuth({}, 'tok-1'));
  });

  afterEach(() => backend.verify());

  it('agrega el Bearer a las llamadas a la API', () => {
    http.get(`${API_BASE}/orders`).subscribe();
    const req = backend.expectOne(`${API_BASE}/orders`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok-1');
    req.flush([]);
  });

  it('no envía el token a otros orígenes ni a endpoints públicos de auth', () => {
    http.get('https://placehold.co/img.png').subscribe();
    const external = backend.expectOne('https://placehold.co/img.png');
    expect(external.request.headers.has('Authorization')).toBeFalse();
    external.flush('');

    http.post(`${API_BASE}/auth/forgot-password`, {}).subscribe();
    const pub = backend.expectOne(`${API_BASE}/auth/forgot-password`);
    expect(pub.request.headers.has('Authorization')).toBeFalse();
    expect(pub.request.withCredentials).toBeTrue();
    pub.flush({});
  });

  it('ante un 401 refresca una vez y reintenta con el token nuevo', () => {
    let result: unknown;
    http.get(`${API_BASE}/orders`).subscribe((r) => (result = r));

    backend
      .expectOne(`${API_BASE}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${API_BASE}/auth/refresh`).flush(makeAuth({}, 'tok-2'));
    const retry = backend.expectOne(`${API_BASE}/orders`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer tok-2');
    retry.flush(['ok']);

    expect(result).toEqual(['ok']);
  });

  it('si el refresh falla, limpia la sesión y lleva al login', () => {
    let failed = false;
    http.get(`${API_BASE}/orders`).subscribe({ error: () => (failed = true) });

    backend
      .expectOne(`${API_BASE}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne(`${API_BASE}/auth/refresh`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(failed).toBeTrue();
    expect(auth.isAuthenticated()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('un 401 del login no dispara refresh (credenciales inválidas)', () => {
    let failed = false;
    http.post(`${API_BASE}/auth/login`, {}).subscribe({ error: () => (failed = true) });
    backend
      .expectOne(`${API_BASE}/auth/login`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectNone(`${API_BASE}/auth/refresh`);
    expect(failed).toBeTrue();
  });
});
