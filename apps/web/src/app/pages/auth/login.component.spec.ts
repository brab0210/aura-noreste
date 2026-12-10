import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { LoginComponent } from './login.component';
import { AuthService } from '../../core/auth/auth.service';
import { makeAuth } from '../../testing/fixtures';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let auth: jasmine.SpyObj<AuthService>;
  let router: Router;

  function setup(query: Record<string, string> = {}) {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['login', 'startOAuth']);
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;

  it('los campos tienen etiqueta y autocompletado correctos', () => {
    setup();
    const email = el().querySelector<HTMLInputElement>('input[name=email]')!;
    expect(email.closest('label')?.textContent).toContain('Email');
    expect(email.autocomplete).toBe('email');
    expect(el().querySelector<HTMLInputElement>('input[name=password]')!.autocomplete).toBe(
      'current-password',
    );
  });

  it('con credenciales válidas vuelve a la ruta pedida', () => {
    setup({ returnUrl: '/checkout' });
    auth.login.and.returnValue(of(makeAuth()));
    fixture.componentInstance.email = 'ana@test.dev';
    fixture.componentInstance.password = 'secreta';
    fixture.componentInstance.onSubmit();

    expect(auth.login).toHaveBeenCalledWith({
      email: 'ana@test.dev',
      password: 'secreta',
      keepSignedIn: false,
    });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/checkout');
  });

  it('ignora un returnUrl externo (open redirect)', () => {
    setup({ returnUrl: 'https://evil.com' });
    auth.login.and.returnValue(of(makeAuth()));
    fixture.componentInstance.onSubmit();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/account');
  });

  it('muestra el error de la API en una región anunciada', () => {
    setup();
    auth.login.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 401, error: { message: 'Credenciales inválidas.' } }),
      ),
    );
    fixture.componentInstance.onSubmit();
    fixture.detectChanges();

    const alert = el().querySelector('[role=alert]');
    expect(alert?.textContent?.trim()).toBe('Credenciales inválidas.');
    expect(fixture.componentInstance.submitting).toBeFalse();
  });

  it('avisa si volvió de un OAuth fallido', () => {
    setup({ error: 'oauth_failed' });
    fixture.detectChanges();
    expect(el().querySelector('[role=alert]')?.textContent).toContain('proveedor externo');
  });
});
