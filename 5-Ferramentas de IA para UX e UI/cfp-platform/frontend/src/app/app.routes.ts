import { Route } from '@angular/router';
import { App } from './app';
import { CfpDashboardComponent } from './cfp-dashboard';

export const appRoutes: Route[] = [
  { path: '', pathMatch: 'full', component: App },
  { path: 'dashboard', component: CfpDashboardComponent },
];
