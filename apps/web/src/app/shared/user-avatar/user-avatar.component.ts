import { Component, computed, input, signal } from '@angular/core';

/** Avatar de usuario: foto si existe; si no, iniciales o una silueta genérica. */
@Component({
  selector: 'app-user-avatar',
  standalone: true,
  host: { '[style.--avatar-size.px]': 'size()' },
  template: `
    @if (avatarUrl() && !imgFailed()) {
      <img
        class="avatar"
        [src]="avatarUrl()"
        [alt]="'Avatar de ' + label()"
        referrerpolicy="no-referrer"
        (error)="imgFailed.set(true)"
      />
    } @else if (initials()) {
      <span class="avatar initials" role="img" [attr.aria-label]="'Avatar de ' + label()">{{ initials() }}</span>
    } @else {
      <span class="avatar generic" role="img" aria-label="Avatar genérico">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="9" r="4" />
          <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </svg>
      </span>
    }
  `,
  styles: [
    `
      :host { display: inline-flex; flex-shrink: 0; }
      .avatar {
        display: flex; align-items: center; justify-content: center;
        box-sizing: border-box;
        width: var(--avatar-size, 34px); height: var(--avatar-size, 34px); border-radius: 50%;
        background: var(--color-sand); color: var(--color-ink);
        font-size: calc(var(--avatar-size, 34px) * 0.38); font-weight: 600; line-height: 1;
        object-fit: cover; overflow: hidden;
      }
      img.avatar { display: block; }
      .generic svg {
        width: 18px; height: 18px; fill: none;
        stroke: var(--color-ink-muted); stroke-width: 1.6; stroke-linecap: round;
      }
      .initials { background: var(--color-brand-primary); color: var(--color-white); }
    `,
  ],
})
export class UserAvatarComponent {
  readonly size = input(34);
  readonly firstName = input<string | null>(null);
  readonly lastName = input<string | null>(null);
  readonly email = input<string | null>(null);
  readonly avatarUrl = input<string | null>(null);

  /** Si la foto externa no carga, se cae a iniciales o silueta. */
  readonly imgFailed = signal(false);

  readonly label = computed(() => this.firstName() || this.email() || 'usuario');

  readonly initials = computed(() => {
    const first = this.firstName()?.trim().charAt(0) ?? '';
    const last = this.lastName()?.trim().charAt(0) ?? '';
    return (first + last).toUpperCase();
  });
}
