import { Routes } from '@angular/router';
import { LoginComponent } from './pages/auth/login.component';
import { RegisterComponent } from './pages/auth/register.component';
import { VerifyEmailComponent } from './pages/auth/verify-email.component';
import { ForgotPasswordComponent } from './pages/auth/forgot-password.component';
import { ResetPasswordComponent } from './pages/auth/reset-password.component';
import { OAuthCallbackComponent } from './pages/auth/oauth-callback.component';
import { AccountComponent } from './pages/account/account.component';
import { ProductComponent } from './pages/product/product.component';
import { CartComponent } from './pages/cart/cart.component';
import { WishlistComponent } from './pages/wishlist/wishlist.component';
import { CheckoutComponent } from './pages/checkout/checkout.component';
import { CheckoutResultComponent } from './pages/checkout/checkout-result.component';
import { OrdersComponent } from './pages/orders/orders.component';
import { OrderDetailComponent } from './pages/orders/order-detail.component';
import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/storefront/storefront.component').then((m) => m.StorefrontComponent),
    title: 'Catálogo',
  },
  { path: 'producto/:slug', component: ProductComponent, title: 'Prenda' },
  { path: 'carrito', component: CartComponent, title: 'Bolsa de compras' },
  { path: 'checkout', component: CheckoutComponent, canActivate: [authGuard], title: 'Finalizar compra' },
  { path: 'checkout/resultado', component: CheckoutResultComponent, canActivate: [authGuard], title: 'Resultado del pago' },
  { path: 'pedidos', component: OrdersComponent, canActivate: [authGuard], title: 'Mis pedidos' },
  { path: 'pedidos/:id', component: OrderDetailComponent, canActivate: [authGuard], title: 'Detalle del pedido' },
  { path: 'favoritos', component: WishlistComponent, canActivate: [authGuard], title: 'Favoritos' },
  { path: 'login', component: LoginComponent, canActivate: [guestGuard], title: 'Iniciar sesión' },
  { path: 'register', component: RegisterComponent, canActivate: [guestGuard], title: 'Crear cuenta' },
  { path: 'verify-email', component: VerifyEmailComponent, title: 'Verificar email' },
  { path: 'forgot-password', component: ForgotPasswordComponent, canActivate: [guestGuard], title: 'Recuperar contraseña' },
  { path: 'reset-password', component: ResetPasswordComponent, title: 'Nueva contraseña' },
  { path: 'oauth/callback', component: OAuthCallbackComponent, title: 'Ingresando' },
  { path: 'account', component: AccountComponent, canActivate: [authGuard], title: 'Mi cuenta' },
  {
    path: 'admin',
    canActivate: [adminGuard],
    title: 'Administración',
    loadChildren: () => import('./pages/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
