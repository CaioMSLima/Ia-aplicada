import { registerLocaleData, CurrencyPipe } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, signal } from '@angular/core';

registerLocaleData(localePt);

export interface PixTransaction {
  id: number;
  title: string;
  amount: number;
  type: 'received' | 'sent';
  date: string;
}

@Component({
  selector: 'app-pix-history',
  standalone: true,
  imports: [CurrencyPipe],
  templateUrl: './pix-history.component.html',
  styleUrl: './pix-history.component.css',
})
export class PixHistoryComponent {
  readonly transactions = signal<PixTransaction[]>([
    { id: 1, title: 'Pix recebido - Erick S.', amount: 500, type: 'received', date: '14 de Março, 14:30' },
    { id: 2, title: 'Transferência enviada - Pagamentos S/A', amount: 150, type: 'sent', date: '13 de Março, 09:15' },
    { id: 3, title: 'Pix recebido - Loja Central', amount: 1250, type: 'received', date: '12 de Março, 18:45' },
  ]);
}

