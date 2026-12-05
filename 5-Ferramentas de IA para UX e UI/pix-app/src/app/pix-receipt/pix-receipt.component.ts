import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-pix-receipt',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './pix-receipt.component.html',
  styleUrl: './pix-receipt.component.css',
})
export class PixReceiptComponent {
  readonly valor = input.required<number>();
  readonly nome = input.required<string>();
  readonly idTransacao = input.required<string>();
  readonly data = input<Date | string | number | null>(null);
  readonly voltar = output<void>();
  protected readonly valorFormatado = computed(() =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(this.valor()),
  );
}
