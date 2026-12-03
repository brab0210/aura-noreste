import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { takeReturnUrl } from '../../core/auth/return-url';

@Component({
  selector: 'app-oauth-callback',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="auth-shell">
      <div class="auth-card">
        <p class="eyebrow">Autenticación externa</p>
        <h1>Completando acceso...</h1>
        <p class="subtitle">Estamos restaurando tu sesión de forma segura.</p>
      </div>
    </section>
  `,
})
export class OAuthCallbackComponent implements OnInit {
  constructor(
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    const status = this.route.snapshot.queryParamMap.get('status');
    this.authService.refreshToken().subscribe({
      next: (res) => {
        const returnUrl = takeReturnUrl();
        if (status === 'onboarding' || res.user.needsOnboarding) {
          this.router.navigate(['/account'], { queryParams: { onboarding: '1' } });
        } else {
          void this.router.navigateByUrl(returnUrl ?? '/account');
        }
      },
      error: () => {
        this.router.navigate(['/login'], { queryParams: { error: 'oauth_failed' } });
      },
    });
  }
}
