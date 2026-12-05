import { Component, signal } from '@angular/core';
import { ErrorModalComponent } from '../error-modal/error-modal.component';
import { PixReceiptComponent } from '../pix-receipt/pix-receipt.component';

@Component({
  selector: 'app-pix-transfer',
  standalone: true,
  imports: [ErrorModalComponent, PixReceiptComponent],
  templateUrl: './pix-transfer.component.html',
})
export class PixTransferComponent {
  protected readonly chavePix = signal('');
  protected readonly nome = signal('');
  protected readonly valor = signal('');
  protected readonly dataAgendamento = signal('');
  protected readonly confirmado = signal(false);
  protected readonly idTransacao = signal('');
  protected readonly mostrarErroLimite = signal(false);

  protected confirmar(event: Event): void {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const valor = Number(this.valor());
    if (!form.reportValidity() || !this.nome().trim() || !this.chavePix().trim() || !Number.isFinite(valor) || valor <= 0) return;
    if (valor > 5000) {
      this.confirmado.set(false);
      this.mostrarErroLimite.set(true);
      return;
    }
    this.idTransacao.set(`${Date.now()}${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`);
    this.confirmado.set(true);
  }

  protected voltar(): void {
    this.confirmado.set(false);
    this.idTransacao.set('');
    this.chavePix.set('');
    this.nome.set('');
    this.valor.set('');
    this.dataAgendamento.set('');
  }
}
