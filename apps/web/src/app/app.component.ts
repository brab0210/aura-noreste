import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { CartService } from './core/cart/cart.service';
import { WishlistService } from './core/wishlist/wishlist.service';
import { formatArs } from './core/money';
import { UserAvatarComponent } from './shared/user-avatar/user-avatar.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterOutlet, UserAvatarComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  styles: [
    `
      .mini-cart-wrap { position: relative; }
      .mini-cart {
        position: absolute; right: 0; top: calc(100% + 8px); z-index: 20;
        width: 300px; background: var(--color-white); border: 1px solid var(--color-border);
        border-radius: var(--radius-md); box-shadow: var(--shadow-md); padding: 16px;
        display: grid; gap: 12px; font-size: 0.9rem;
      }
      .mini-cart ul { list-style: none; display: grid; gap: 8px; }
      .mini-cart li { display: flex; justify-content: space-between; gap: 8px; }
      .mini-cart .empty, .mini-cart .more { color: var(--color-ink-muted); }
      .mini-cart a.view { color: var(--color-brand-primary); font-weight: 600; }
      .account-link { display: inline-flex; align-items: center; gap: 10px; padding: 4px 12px 4px 6px; }
    `,
  ],
})
export class AppComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);
  readonly formatArs = formatArs;

  readonly title = 'Aura Noreste';
  readonly user = this.authService.user;
  readonly isAuthenticated = this.authService.isAuthenticated;
  readonly miniCartOpen = signal(false);
  /** El backoffice usa su propio layout, sin el encabezado de la tienda. */
  readonly isAdminArea = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => /^\/admin(\/|\?|$)/.test(e.urlAfterRedirects)),
    ),
    { initialValue: false },
  );

  constructor() {
    // Carrito y favoritos siguen a la sesión: invitado ↔ usuario.
    effect(() => {
      if (this.isAuthenticated()) {
        this.cart.mergeAfterLogin().subscribe({
          error: () => this.cart.load().subscribe({ error: () => this.cart.reset() }),
        });
        this.wishlist.load().subscribe({ error: () => this.wishlist.reset() });
      } else {
        this.wishlist.reset();
        this.cart.load().subscribe({ error: () => this.cart.reset() });
      }
    });
  }

  toggleMiniCart(): void {
    this.miniCartOpen.update((open) => !open);
  }

  closeMiniCart(): void {
    this.miniCartOpen.set(false);
  }

  logout(): void {
    this.authService.logout().subscribe(() => this.router.navigate(['/']));
  }
}
