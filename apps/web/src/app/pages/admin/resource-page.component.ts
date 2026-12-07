import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable, map } from 'rxjs';
import { apiErrorMessage } from '../../core/api-error';
import { AdminService, Row } from './admin.service';
import { Field, RESOURCES, Resource } from './resources';

type Draft = Record<string, string | number | boolean | null>;

/** Fecha ISO → valor de `datetime-local` en hora local. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** ABM genérico para las entidades simples definidas en `resources.ts`. */
@Component({
  selector: 'app-admin-resource',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styleUrl: './admin.scss',
  template: `
    <h1>{{ resource.title }}</h1>

    <form class="card" #form="ngForm" (ngSubmit)="save()">
      <h2>{{ editingId() ? 'Editar' : 'Crear' }} {{ resource.singular }}</h2>
      <div class="fields">
        <ng-container *ngFor="let f of resource.fields">
          <label *ngIf="visible(f)" [class.check]="f.type === 'checkbox'" [class.wide]="f.type === 'textarea'">
            <input *ngIf="f.type === 'checkbox'" type="checkbox" [name]="f.key" [(ngModel)]="draft[f.key]" />
            {{ f.label }}
            <select *ngIf="f.type === 'select'" [name]="f.key" [(ngModel)]="draft[f.key]" [required]="!!f.required">
              <option [ngValue]="null">Elegí…</option>
              <option *ngFor="let o of options(f)" [ngValue]="o.value">{{ o.label }}</option>
            </select>
            <textarea *ngIf="f.type === 'textarea'" rows="3" [name]="f.key" [(ngModel)]="draft[f.key]"></textarea>
            <input *ngIf="f.type === 'text'" type="text" [name]="f.key" [(ngModel)]="draft[f.key]" [required]="!!f.required" />
            <input *ngIf="f.type === 'number'" type="number" [name]="f.key" [(ngModel)]="draft[f.key]" [required]="!!f.required" />
            <input *ngIf="f.type === 'color'" type="color" [name]="f.key" [(ngModel)]="draft[f.key]" />
            <input *ngIf="f.type === 'datetime'" type="datetime-local" [name]="f.key" [(ngModel)]="draft[f.key]" />
          </label>
        </ng-container>
      </div>
      <p class="error-text" role="alert" *ngIf="error()">{{ error() }}</p>
      <div class="actions">
        <button type="submit" class="btn-primary" [disabled]="form.invalid || saving()">
          {{ saving() ? 'Guardando…' : 'Guardar' }}
        </button>
        <button type="button" class="btn-secondary" *ngIf="editingId()" (click)="reset()">Cancelar</button>
      </div>
    </form>

    <div class="card table-wrap">
      <p role="status" *ngIf="loading()">Cargando…</p>
      <p class="muted" *ngIf="!loading() && !rows().length">Todavía no hay registros.</p>
      <table *ngIf="rows().length">
        <thead>
          <tr>
            <th *ngFor="let f of columns">{{ f.label }}</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let row of rows()">
            <td *ngFor="let f of columns">{{ cell(row, f) }}</td>
            <td class="actions">
              <button type="button" class="icon-button" title="Editar" [attr.aria-label]="'Editar ' + (row['name'] || row['code'])" (click)="edit(row)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg>
              </button>
              <button type="button" class="icon-button danger" title="Eliminar" [attr.aria-label]="'Eliminar ' + (row['name'] || row['code'])" (click)="remove(row)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  `,
})
export class ResourcePageComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly route = inject(ActivatedRoute);

  resource!: Resource;
  columns: Field[] = [];
  draft: Draft = {};
  readonly rows = signal<Row[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private readonly loaded = signal<Record<string, { value: string; label: string }[]>>({});

  ngOnInit(): void {
    this.resource = RESOURCES[this.route.snapshot.data['resource'] as string];
    this.columns = this.resource.fields.filter((f) => f.column);
    this.reset();
    this.load();
    for (const field of this.resource.fields) {
      if (field.source) this.loadOptions(field.source);
    }
  }

  options(field: Field) {
    return field.source ? (this.loaded()[field.source] ?? []) : (field.options ?? []);
  }

  visible(field: Field): boolean {
    return !field.showWhen || this.draft[field.showWhen.key] === field.showWhen.value;
  }

  cell(row: Row, field: Field): string {
    const value = row[field.key];
    if (field.type === 'checkbox') return value ? 'Sí' : 'No';
    if (field.type === 'select') {
      return this.options(field).find((o) => o.value === value)?.label ?? String(value ?? '—');
    }
    return String(value ?? '—');
  }

  edit(row: Row): void {
    this.editingId.set(row.id);
    this.error.set(null);
    this.draft = {};
    for (const f of this.resource.fields) {
      const value = row[f.key] as Draft[string] | undefined;
      this.draft[f.key] =
        f.type === 'datetime' && value ? toLocalInput(String(value)) : (value ?? this.empty(f));
    }
    window.scrollTo({ top: 0 });
  }

  reset(): void {
    this.editingId.set(null);
    this.error.set(null);
    this.draft = {};
    for (const f of this.resource.fields) this.draft[f.key] = this.empty(f);
  }

  save(): void {
    const body: Record<string, unknown> = {};
    for (const f of this.resource.fields) {
      const value = this.visible(f) ? this.draft[f.key] : null;
      if (value === null || value === '') {
        if (f.nullable) body[f.key] = null;
      } else {
        body[f.key] = f.type === 'datetime' ? new Date(String(value)).toISOString() : value;
      }
    }
    const id = this.editingId();
    const request: Observable<unknown> = id
      ? this.admin.update(this.resource.path, id, body)
      : this.admin.create(this.resource.path, body);
    this.saving.set(true);
    this.error.set(null);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.reset();
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos guardar.'));
      },
    });
  }

  remove(row: Row): void {
    const label = String(row['name'] ?? row['code']);
    if (!window.confirm(`¿Eliminar ${this.resource.singular} "${label}"?`)) return;
    this.admin.remove(this.resource.path, row.id).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(apiErrorMessage(err, 'No pudimos eliminar.')),
    });
  }

  private empty(field: Field): Draft[string] {
    if (field.type === 'checkbox') return true;
    if (field.type === 'color') return '#526451';
    return field.type === 'select' || field.type === 'number' ? null : '';
  }

  private load(): void {
    this.admin.list(this.resource.path).subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos cargar el listado.'));
      },
    });
  }

  private loadOptions(source: 'categories' | 'products'): void {
    const items$: Observable<{ id: string; name?: unknown }[]> =
      source === 'categories'
        ? this.admin.list('categories')
        : this.admin.products({ limit: 100 }).pipe(map((page) => page.items));
    items$.subscribe({
      next: (items) =>
        this.loaded.update((all) => ({
          ...all,
          [source]: items.map((i) => ({ value: i.id, label: String(i.name) })),
        })),
      error: (err) => this.error.set(apiErrorMessage(err, 'No pudimos cargar las opciones.')),
    });
  }
}
