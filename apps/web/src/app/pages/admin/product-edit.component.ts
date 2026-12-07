import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { apiErrorMessage } from '../../core/api-error';
import { formatArs } from '../../core/money';
import { AdminImage, AdminProduct, AdminService, AdminVariant, Row } from './admin.service';

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type VariantDraft = Omit<AdminVariant, 'id'> & { id: string | null };

const emptyVariant = (): VariantDraft => ({
  id: null,
  sku: '',
  size: '',
  color: '',
  colorCode: null,
  priceArs: null,
  stock: 0,
});

@Component({
  selector: 'app-admin-product',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  styleUrl: './admin.scss',
  template: `
    <p><a class="inline-link" routerLink="/admin/productos">← Productos</a></p>
    <h1>{{ product()?.name || 'Nuevo producto' }}</h1>
    <p role="alert" class="alert error" *ngIf="error()">{{ error() }}</p>
    <p role="status" class="alert success" *ngIf="notice()">{{ notice() }}</p>

    <form class="card" [formGroup]="form" (ngSubmit)="save()">
      <h2>Datos</h2>
      <div class="fields">
        <label>Nombre
          <input formControlName="name" />
          <span class="error-text" *ngIf="invalid('name')">Ingresá un nombre.</span>
        </label>
        <label>Slug (opcional)
          <input formControlName="slug" />
          <span class="error-text" *ngIf="invalid('slug')">Minúsculas, números y guiones.</span>
        </label>
        <label>Precio base (ARS)
          <input formControlName="basePriceArs" inputmode="decimal" />
          <span class="error-text" *ngIf="invalid('basePriceArs')">Ejemplo: 29750 o 29750.50</span>
        </label>
        <label>Género
          <select formControlName="gender">
            <option value="UNISEX">Unisex</option>
            <option value="WOMEN">Mujer</option>
            <option value="MEN">Hombre</option>
          </select>
        </label>
        <label>Categoría
          <select formControlName="categoryId">
            <option value="" disabled>Elegí…</option>
            <option *ngFor="let c of categories()" [value]="c.id">{{ c['name'] }}</option>
          </select>
          <span class="error-text" *ngIf="invalid('categoryId')">Elegí una categoría.</span>
        </label>
        <label>Marca
          <select formControlName="brandId">
            <option value="">Sin marca</option>
            <option *ngFor="let b of brands()" [value]="b.id">{{ b['name'] }}</option>
          </select>
        </label>
        <label class="wide">Descripción
          <textarea rows="4" formControlName="description"></textarea>
          <span class="error-text" *ngIf="invalid('description')">Ingresá una descripción.</span>
        </label>
        <label class="check"><input type="checkbox" formControlName="isFeatured" /> Destacado</label>
      </div>
      <div class="actions">
        <button type="submit" class="btn-primary" [disabled]="busy()">Guardar</button>
        <button type="button" class="btn-secondary" *ngIf="product() as p" [disabled]="busy()" (click)="togglePublish(p)">
          {{ p.isActive ? 'Pausar' : 'Publicar' }}
        </button>
        <span class="muted" *ngIf="product() as p">{{ p.isActive ? 'Visible en la tienda' : 'No visible en la tienda' }}</span>
        <a class="inline-link" *ngIf="product()?.isActive" [routerLink]="['/producto', product()!.slug]" target="_blank">Ver en la tienda</a>
      </div>
    </form>

    <ng-container *ngIf="product() as p; else saveFirst">
      <section class="card table-wrap">
        <h2>Variantes y stock</h2>
        <p class="muted" *ngIf="!colors().length || !sizes().length">Cargá primero colores y talles.</p>
        <table>
          <thead>
            <tr><th>SKU</th><th>Talle</th><th>Color</th><th>Precio propio</th><th>Stock</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let v of variants; trackBy: trackVariant; let i = index">
              <td><input [(ngModel)]="v.sku" [attr.aria-label]="'SKU fila ' + (i + 1)" /></td>
              <td>
                <select [(ngModel)]="v.size" [attr.aria-label]="'Talle fila ' + (i + 1)">
                  <option value="" disabled>Elegí…</option>
                  <option *ngFor="let s of sizes()" [value]="s['name']">{{ s['name'] }}</option>
                </select>
              </td>
              <td>
                <select [(ngModel)]="v.color" [attr.aria-label]="'Color fila ' + (i + 1)">
                  <option value="" disabled>Elegí…</option>
                  <option *ngFor="let c of colors()" [value]="c['name']">{{ c['name'] }}</option>
                </select>
              </td>
              <td><input [(ngModel)]="v.priceArs" inputmode="decimal" placeholder="Usa el base" [attr.aria-label]="'Precio fila ' + (i + 1)" /></td>
              <td><input type="number" min="0" [(ngModel)]="v.stock" [attr.aria-label]="'Stock fila ' + (i + 1)" /></td>
              <td class="actions">
                <button type="button" class="icon-button" [title]="v.id ? 'Guardar' : 'Agregar'" [attr.aria-label]="v.id ? 'Guardar variante ' + v.sku : 'Agregar variante'" [disabled]="busy() || !v.sku || !v.size || !v.color" (click)="saveVariant(v)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="v.id ? 'M5 12l5 5L19 7' : 'M12 5v14M5 12h14'" /></svg>
                </button>
                <button type="button" class="icon-button danger" title="Eliminar" [attr.aria-label]="'Eliminar variante ' + v.sku" *ngIf="v.id" [disabled]="busy()" (click)="deleteVariant(v)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card">
        <h2>Imágenes</h2>
        <div class="thumbs">
          <figure *ngFor="let img of p.images">
            <img [src]="img.url" [alt]="img.altText || p.name" />
            <label>Orden <input type="number" min="0" max="100" [value]="img.order" (change)="reorder(img, $event)" /></label>
            <button type="button" class="icon-button danger" title="Eliminar imagen" aria-label="Eliminar imagen" (click)="deleteImage(img)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
            </button>
          </figure>
        </div>
        <p class="muted" *ngIf="!p.images.length">Sin imágenes todavía.</p>
        <label>Subir imagen (JPG, PNG o WEBP, hasta 5 MB)
          <input type="file" accept="image/jpeg,image/png,image/webp" [disabled]="busy()" (change)="upload($event)" />
        </label>
      </section>

      <section class="card">
        <h2>Vista previa</h2>
        <div class="preview">
          <img *ngIf="p.images[0]" [src]="p.images[0].url" [alt]="p.name" />
          <strong>{{ form.controls.name.value }}</strong>
          <span>{{ formatArs(form.controls.basePriceArs.value || 0) }}</span>
          <span class="muted">{{ form.controls.description.value }}</span>
        </div>
      </section>
    </ng-container>
    <ng-template #saveFirst>
      <p class="muted">Guardá los datos para cargar variantes e imágenes.</p>
    </ng-template>
  `,
})
export class ProductEditComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly formatArs = formatArs;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    slug: ['', Validators.pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)],
    basePriceArs: ['', [Validators.required, Validators.pattern(MONEY)]],
    gender: ['UNISEX'],
    categoryId: ['', Validators.required],
    brandId: [''],
    description: ['', Validators.required],
    isFeatured: [false],
  });

  readonly product = signal<AdminProduct | null>(null);
  readonly categories = signal<Row[]>([]);
  readonly brands = signal<Row[]>([]);
  readonly colors = signal<Row[]>([]);
  readonly sizes = signal<Row[]>([]);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  /** Filas editables; la última es la de alta. */
  variants: VariantDraft[] = [emptyVariant()];

  ngOnInit(): void {
    const lists = { categories: this.categories, brands: this.brands, colors: this.colors, sizes: this.sizes };
    for (const [path, target] of Object.entries(lists)) {
      this.admin.list(path).subscribe({
        next: (rows) => target.set(rows),
        error: (err) => this.error.set(apiErrorMessage(err, 'No pudimos cargar las opciones.')),
      });
    }
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.reload(id, true);
  }

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  trackVariant(index: number, variant: VariantDraft): string | number {
    return variant.id ?? index;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { slug, brandId, ...rest } = this.form.getRawValue();
    const body = { ...rest, ...(slug ? { slug } : {}), brandId: brandId || null };
    const current = this.product();
    if (current) {
      this.run(this.admin.update('products', current.id, body), 'Cambios guardados.', () => this.reload(current.id, true));
    } else {
      this.run(this.admin.create<AdminProduct>('products', body), 'Producto creado en pausa.', (created) => {
        void this.router.navigate(['/admin/productos', created.id]);
      });
    }
  }

  togglePublish(product: AdminProduct): void {
    this.run(
      this.admin.update('products', product.id, { isActive: !product.isActive }),
      product.isActive ? 'Producto pausado.' : 'Producto publicado.',
      () => this.reload(product.id),
    );
  }

  saveVariant(variant: VariantDraft): void {
    const productId = this.product()!.id;
    const code = this.colors().find((c) => c['name'] === variant.color)?.['code'] as string | null | undefined;
    const body = {
      sku: variant.sku.trim(),
      size: variant.size,
      color: variant.color,
      ...(code ? { colorCode: code } : {}),
      priceArs: variant.priceArs || null,
      stock: Number(variant.stock),
    };
    const request: Observable<unknown> = variant.id
      ? this.admin.update('variants', variant.id, body)
      : this.admin.create(`products/${productId}/variants`, body);
    this.run(request, 'Variante guardada.', () => this.reload(productId));
  }

  deleteVariant(variant: VariantDraft): void {
    if (!window.confirm(`¿Eliminar la variante ${variant.sku}?`)) return;
    this.run(this.admin.remove('variants', variant.id!), 'Variante eliminada.', () => this.reload(this.product()!.id));
  }

  upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      this.error.set('La imagen supera los 5 MB.');
      return;
    }
    const data = new FormData();
    data.append('file', file);
    const id = this.product()!.id;
    this.run(this.admin.create(`products/${id}/images`, data), 'Imagen subida.', () => this.reload(id));
  }

  reorder(image: AdminImage, event: Event): void {
    const order = Number((event.target as HTMLInputElement).value);
    this.run(this.admin.update('images', image.id, { order }), 'Orden actualizado.', () => this.reload(this.product()!.id));
  }

  deleteImage(image: AdminImage): void {
    if (!window.confirm('¿Eliminar la imagen?')) return;
    this.run(this.admin.remove('images', image.id), 'Imagen eliminada.', () => this.reload(this.product()!.id));
  }

  private run<T>(request: Observable<T>, success: string, then: (value: T) => void): void {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    request.subscribe({
      next: (value) => {
        this.busy.set(false);
        this.notice.set(success);
        then(value);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos completar la acción.'));
      },
    });
  }

  /** `fillForm` en falso conserva lo que se esté editando en los datos. */
  private reload(id: string, fillForm = false): void {
    this.admin.product(id).subscribe({
      next: (product) => {
        this.product.set(product);
        this.variants = [...product.variants.map((v) => ({ ...v })), emptyVariant()];
        if (fillForm) {
          this.form.patchValue({ ...product, brandId: product.brandId ?? '' });
        }
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'No pudimos cargar el producto.')),
    });
  }
}
