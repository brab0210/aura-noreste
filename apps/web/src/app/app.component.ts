import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { filter, map, skip } from 'rxjs';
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
      .account-link { display: inline-flex; align-items: center; gap: 10px; padding: 4px; }
    `,
  ],
})
export class AppComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);
  readonly wishlistCount = computed(() => this.wishlist.productIds().size);
  readonly formatArs = formatArs;

  readonly title = 'Aura Noreste';
  readonly user = this.authService.user;
  readonly isAuthenticated = this.authService.isAuthenticated;
  /** Menú hamburguesa (≤900px). */
  readonly menuOpen = signal(false);
  /** El backoffice usa su propio layout, sin el encabezado de la tienda. */
  readonly isAdminArea = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => /^\/admin(\/|\?|$)/.test(e.urlAfterRedirects)),
    ),
    { initialValue: false },
  );

  constructor() {
    // Al cambiar de página, el foco va al contenido nuevo: el lector de pantalla
    // lo anuncia y el teclado no queda en el link que ya no existe.
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.menuOpen.set(false);
        this.mainContent().nativeElement.focus({ preventScroll: true });
      });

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

  private readonly mainContent = viewChild.required<ElementRef<HTMLElement>>('mainContent');

  /** Skip link: lleva el foco al contenido sin cambiar la URL. */
  focusMain(event: Event): void {
    event.preventDefault();
    this.mainContent().nativeElement.focus();
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMenu();
  }

  logout(): void {
    this.authService.logout().subscribe(() => this.router.navigate(['/']));
  }
}
