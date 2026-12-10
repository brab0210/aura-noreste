import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { API_BASE } from '../api-base';
import { makeAuth } from '../../testing/fixtures';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => http.verify());

  it('login guarda la sesión sólo en memoria (nunca en storage)', () => {
    service.login({ email: 'ana@test.dev', password: 'x' }).subscribe();
    const req = http.expectOne(`${API_BASE}/auth/login`);
    expect(req.request.withCredentials).toBeTrue();
    req.flush(makeAuth());

    expect(service.isAuthenticated()).toBeTrue();
    expect(service.accessToken()).toBe('tok-1');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('restoreSession usa la cookie de refresh y marca inicializado aunque falle', async () => {
    const pending = service.restoreSession();
    http
      .expectOne(`${API_BASE}/auth/refresh`)
      .flush({ message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    await pending;

    expect(service.initialized()).toBeTrue();
    expect(service.isAuthenticated()).toBeFalse();
  });

  it('restoreSession no repite la llamada una vez inicializado', async () => {
    const first = service.restoreSession();
    http.expectOne(`${API_BASE}/auth/refresh`).flush(makeAuth());
    await first;
    await service.restoreSession();
    http.expectNone(`${API_BASE}/auth/refresh`);
    expect(service.user()?.email).toBe('ana@test.dev');
  });

  it('logout limpia la sesión aunque la API falle', () => {
    service.login({ email: 'a', password: 'b' }).subscribe();
    http.expectOne(`${API_BASE}/auth/login`).flush(makeAuth());

    service.logout().subscribe();
    http
      .expectOne(`${API_BASE}/auth/logout`)
      .flush(null, { status: 500, statusText: 'Error' });
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.accessToken()).toBeNull();
  });

  it('createAddress por defecto desmarca las demás', () => {
    service.login({ email: 'a', password: 'b' }).subscribe();
    http.expectOne(`${API_BASE}/auth/login`).flush(
      makeAuth({
        addresses: [
          {
            id: 'a1', label: 'Casa', street: 'X', number: '1', city: 'Posadas',
            province: 'Misiones', postalCode: '3300', isDefault: true,
          },
        ],
      }),
    );
    service
      .createAddress({
        label: 'Trabajo', street: 'Y', number: '2', city: 'Oberá',
        province: 'Misiones', postalCode: '3360', isDefault: true,
      })
      .subscribe();
    http.expectOne(`${API_BASE}/users/me/addresses`).flush({
      id: 'a2', label: 'Trabajo', street: 'Y', number: '2', city: 'Oberá',
      province: 'Misiones', postalCode: '3360', isDefault: true,
    });

    const addresses = service.user()!.addresses;
    expect(addresses.map((a) => [a.id, a.isDefault])).toEqual([
      ['a2', true],
      ['a1', false],
    ]);
  });
});
