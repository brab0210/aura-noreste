import { Component, computed, inject, input } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

/** Datos de la tarjeta de prueba (sandbox) de Mercado Pago y cupo de compras. */
@Component({
  selector: 'app-test-card',
  standalone: true,
  template: `
    <p class="intro">Esta tienda es una demo: pagá en Mercado Pago con esta tarjeta de prueba. No se cobra dinero real.</p>
    <dl>
      <div><dt>Tarjeta</dt><dd>Mastercard Crédito</dd></div>
      <div><dt>Número</dt><dd>5031 7557 3453 0604</dd></div>
      <div><dt>Código</dt><dd>123</dd></div>
      <div><dt>Vencimiento</dt><dd>11/30</dd></div>
      <div><dt>Documento</dt><dd>12345678</dd></div>
      <div><dt>Titular APRO</dt><dd>Pago aprobado</dd></div>
      <div><dt>Titular FUND</dt><dd>Rechazo por saldo insuficiente</dd></div>
    </dl>
    @if (!isAdmin()) {
      <p class="limit">
        Podés hacer solo 2 compras de prueba (los pagos rechazados no cuentan).
        @if (remaining() !== null) {
          <strong>Te quedan {{ remaining() }}.</strong>
        }
      </p>
    }
  `,
  styles: [
    `
      :host { display: block; font-size: 0.875rem; color: var(--color-ink); text-align: left; }
      dl { display: grid; gap: var(--space-xs); margin: var(--space-md) 0; }
      dl div { display: flex; justify-content: space-between; gap: var(--space-md); }
      dt { color: var(--color-ink-muted); }
      dd { margin: 0; font-weight: 600; text-align: right; }
      .intro, .limit { margin: 0; }
      .limit { background: var(--color-canvas-subtle); border-radius: var(--radius-sm); padding: var(--space-sm); }
    `,
  ],
})
export class TestCardComponent {
  private readonly auth = inject(AuthService);
  /** Compras que le quedan al usuario; `null` si todavía no se conoce. */
  readonly remaining = input<number | null>(null);
  readonly isAdmin = computed(() => this.auth.user()?.role === 'ADMIN');
}
