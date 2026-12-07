import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/api-error';
import { formatArs } from '../../core/money';
import { AdminProduct, AdminService } from './admin.service';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  styleUrl: './admin.scss',
  template: `
    <h1>Productos</h1>
    <form class="bar" (ngSubmit)="load(1)">
      <label>Buscar <input name="search" [(ngModel)]="search" placeholder="Nombre" /></label>
      <label>Estado
        <select name="status" [(ngModel)]="status" (ngModelChange)="load(1)">
          <option value="">Publicados y pausados</option>
          <option value="published">Publicados</option>
          <option value="soldout">Agotados</option>
          <option value="draft">Pausados</option>
          <option value="archived">Archivados</option>
        </select>
      </label>
      <button type="submit" class="btn-secondary">Buscar</button>
      <a class="btn-primary" routerLink="nuevo">Nuevo producto</a>
    </form>

    <div class="card table-wrap">
      <p role="status" *ngIf="loading()">Cargando…</p>
      <p role="alert" class="error-text" *ngIf="error()">{{ error() }}</p>
      <p class="muted" *ngIf="!loading() && !error() && !items().length">No hay productos con esos filtros.</p>
      <table *ngIf="items().length">
        <thead>
          <tr><th>Nombre</th><th>Categoría</th><th>Precio</th><th>Stock</th><th>Estado</th><th>Acciones</th></tr>
        </thead>
        <tbody>
          <tr *ngFor="let p of items()">
            <td><a class="inline-link" [routerLink]="p.id">{{ p.name }}</a></td>
            <td>{{ p.category?.name }}</td>
            <td>{{ formatArs(p.basePriceArs) }}</td>
            <td>{{ stock(p) }}</td>
            <td>{{ statusLabel(p) }}</td>
            <td class="actions">
              <button
                type="button"
                class="icon-button"
                [title]="p.isActive ? 'Pausar' : 'Publicar'"
                [attr.aria-label]="(p.isActive ? 'Pausar ' : 'Publicar ') + p.name"
                (click)="togglePublish(p)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path [attr.d]="p.isActive ? 'M9 5v14M15 5v14' : 'M7 5l12 7-12 7z'" />
                </svg>
              </button>
              <button
                type="button"
                class="icon-button danger"
                title="Archivar"
                [attr.aria-label]="'Archivar ' + p.name"
                *ngIf="!p.archivedAt"
                (click)="archive(p)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4" />
                </svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="actions" *ngIf="total() > limit">
      <button type="button" class="btn-secondary" [disabled]="page() === 1" (click)="load(page() - 1)">Anterior</button>
      <span>Página {{ page() }} de {{ pages() }}</span>
      <button type="button" class="btn-secondary" [disabled]="page() >= pages()" (click)="load(page() + 1)">Siguiente</button>
    </div>
  `,
})
export class ProductListComponent implements OnInit {
  private readonly admin = inject(AdminService);
  readonly formatArs = formatArs;
  readonly limit = 20;

  search = '';
  status = '';
  readonly items = signal<AdminProduct[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load(1);
  }

  pages(): number {
    return Math.max(1, Math.ceil(this.total() / this.limit));
  }

  stock(product: AdminProduct): number {
    return product.variants.reduce((sum, v) => sum + v.stock, 0);
  }

  statusLabel(product: AdminProduct): string {
    if (product.archivedAt) return 'Archivado';
    if (!product.isActive) return 'Pausado';
    return this.stock(product) > 0 ? 'Publicado' : 'Agotado';
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.admin
      .products({ page, limit: this.limit, search: this.search.trim(), status: this.status })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.total.set(res.total);
          this.page.set(res.page);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set(apiErrorMessage(err, 'No pudimos cargar los productos.'));
        },
      });
  }

  togglePublish(product: AdminProduct): void {
    this.admin.update('products', product.id, { isActive: !product.isActive }).subscribe({
      next: () => this.load(this.page()),
      error: (err) => this.error.set(apiErrorMessage(err, 'No pudimos cambiar el estado.')),
    });
  }

  archive(product: AdminProduct): void {
    if (!window.confirm(`¿Archivar "${product.name}"? Deja de verse en la tienda.`)) return;
    this.admin.remove('products', product.id).subscribe({
      next: () => this.load(this.page()),
      error: (err) => this.error.set(apiErrorMessage(err, 'No pudimos archivar.')),
    });
  }
}
