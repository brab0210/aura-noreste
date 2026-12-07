import { Routes } from '@angular/router';
import { AdminLayoutComponent } from './admin-layout.component';
import { ProductEditComponent } from './product-edit.component';
import { ProductListComponent } from './product-list.component';
import { ResourcePageComponent } from './resource-page.component';
import { RESOURCES } from './resources';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'productos' },
      { path: 'productos', component: ProductListComponent },
      { path: 'productos/nuevo', component: ProductEditComponent },
      { path: 'productos/:id', component: ProductEditComponent },
      ...Object.keys(RESOURCES).map((resource) => ({
        path: resource,
        component: ResourcePageComponent,
        data: { resource },
      })),
    ],
  },
];
