import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';

type Currency = 'ARS' | 'USD';

@Component({
  selector: 'app-root',
  imports: [CommonModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  readonly title = 'Aura Noreste';
  readonly bnaSellRate = 1625;
  currency: Currency = 'ARS';

  readonly products = [
    { name: 'Camisa Bruma', category: 'Camisas', priceArs: 89900 },
    { name: 'Remera Yerba', category: 'Remeras', priceArs: 42500 },
    { name: 'Pantalón Monte', category: 'Pantalones', priceArs: 112000 },
    { name: 'Vestido Alba', category: 'Vestidos', priceArs: 98500 },
  ];

  toggleCurrency(): void {
    this.currency = this.currency === 'ARS' ? 'USD' : 'ARS';
  }

  displayPrice(priceArs: number): string {
    if (this.currency === 'ARS') {
      return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        maximumFractionDigits: 0,
      }).format(priceArs);
    }

    return `${new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 1,
    }).format(priceArs / this.bnaSellRate)} aprox.`;
  }
}
