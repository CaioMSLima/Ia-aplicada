import { Route } from '@angular/router';
import { App } from './app';
import { CfpDashboardComponent } from './cfp-dashboard';
import { EventRegistration } from './event-registration';

export const appRoutes: Route[] = [
  { path: '', pathMatch: 'full', component: App },
  { path: 'dashboard', component: CfpDashboardComponent },
  { path: 'event/new', component: EventRegistration },
];
