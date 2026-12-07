import { Routes } from '@angular/router';
import { StorefrontComponent } from './pages/storefront/storefront.component';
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
  { path: '', component: StorefrontComponent },
  { path: 'producto/:slug', component: ProductComponent },
  { path: 'carrito', component: CartComponent },
  { path: 'checkout', component: CheckoutComponent, canActivate: [authGuard] },
  { path: 'checkout/resultado', component: CheckoutResultComponent, canActivate: [authGuard] },
  { path: 'pedidos', component: OrdersComponent, canActivate: [authGuard] },
  { path: 'pedidos/:id', component: OrderDetailComponent, canActivate: [authGuard] },
  { path: 'favoritos', component: WishlistComponent, canActivate: [authGuard] },
  { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
  { path: 'register', component: RegisterComponent, canActivate: [guestGuard] },
  { path: 'verify-email', component: VerifyEmailComponent },
  { path: 'forgot-password', component: ForgotPasswordComponent, canActivate: [guestGuard] },
  { path: 'reset-password', component: ResetPasswordComponent },
  { path: 'oauth/callback', component: OAuthCallbackComponent },
  { path: 'account', component: AccountComponent, canActivate: [authGuard] },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadChildren: () => import('./pages/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
