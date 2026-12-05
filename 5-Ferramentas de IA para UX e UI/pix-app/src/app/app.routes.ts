import { Routes } from '@angular/router';
import { PixTransferComponent } from './pix-transfer/pix-transfer.component';
import { PixHistoryComponent } from './pix-history/pix-history.component';

export const routes: Routes = [
  { path: '', component: PixTransferComponent, pathMatch: 'full' },
  { path: 'pix', component: PixTransferComponent },
  { path: 'extrato', component: PixHistoryComponent },
];
