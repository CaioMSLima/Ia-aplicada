import { Routes } from '@angular/router';
import { DashboardComponent } from './dashboard/dashboard.component';
import { DetailComponent } from './detail/detail.component';
import { ShopShell } from './shop-shell';

export const appRoutes: Routes = [
  {
    path: '',
    component: DashboardComponent,
    title: 'Brag-Bot | Pós IA UNIPDS',
  },
  {
    path: 'detail/:id',
    component: DetailComponent,
    title: 'Conquista | Brag-Bot',
  },
  {
    path: 'products',
    component: ShopShell,
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadChildren: () =>
          import('@org/shop/feature-products').then(
            (m) => m.featureProductsRoutes,
          ),
      },
      {
        path: '',
        loadChildren: () =>
          import('@org/shop/feature-product-detail').then(
            (m) => m.featureProductDetailRoutes,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
