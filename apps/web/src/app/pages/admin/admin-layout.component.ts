import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="admin">
      <nav aria-label="Administración">
        <strong>Backoffice</strong>
        <a routerLink="productos" routerLinkActive="active">Productos</a>
        <a routerLink="categorias" routerLinkActive="active">Categorías</a>
        <a routerLink="marcas" routerLinkActive="active">Marcas</a>
        <a routerLink="colores" routerLinkActive="active">Colores</a>
        <a routerLink="talles" routerLinkActive="active">Talles</a>
        <a routerLink="cupones" routerLinkActive="active">Cupones</a>
        <a routerLink="promociones" routerLinkActive="active">Promociones</a>
        <a routerLink="/" class="back">← Volver a la tienda</a>
      </nav>
      <div class="admin-content"><router-outlet /></div>
    </div>
  `,
  styles: [
    `
      .admin { display: grid; grid-template-columns: 220px minmax(0, 1fr); min-height: 100vh; }
      nav { display: flex; flex-direction: column; gap: 4px; padding: 24px 16px; background: var(--color-canvas-subtle); border-right: 1px solid var(--color-border); }
      strong { font-family: var(--font-serif); font-size: 1.4rem; margin-bottom: 12px; }
      a { padding: 8px 10px; border-radius: var(--radius-sm); }
      a.active { background: var(--color-brand-primary); color: var(--color-white); }
      .back { margin-top: 16px; font-size: 0.85rem; }
      .admin-content { padding: 24px; }
      @media (max-width: 720px) {
        .admin { grid-template-columns: 1fr; }
        nav { flex-direction: row; flex-wrap: wrap; align-items: center; }
        strong, .back { margin: 0; }
      }
    `,
  ],
})
export class AdminLayoutComponent {}
