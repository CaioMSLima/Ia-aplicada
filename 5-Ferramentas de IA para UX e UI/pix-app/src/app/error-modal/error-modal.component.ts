import { afterNextRender, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, viewChild } from '@angular/core';

let nextModalId = 0;

@Component({
  selector: 'app-error-modal',
  standalone: true,
  templateUrl: './error-modal.component.html',
  styleUrl: './error-modal.component.css',
})
export class ErrorModalComponent implements OnDestroy {
  @Input({ required: true }) title = '';
  @Input({ required: true }) message = '';
  @Output() readonly closed = new EventEmitter<void>();

  protected readonly titleId = `error-modal-title-${nextModalId++}`;
  protected readonly messageId = `${this.titleId}-message`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private previouslyFocused: HTMLElement | null = null;
  private hasClosed = false;

  constructor() {
    afterNextRender(() => {
      this.previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.dialog().nativeElement.showModal();
    });
  }

  protected close(): void {
    if (this.hasClosed) return;
    this.hasClosed = true;
    this.dialog().nativeElement.close();
    this.previouslyFocused?.focus();
    this.closed.emit();
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  ngOnDestroy(): void {
    if (!this.hasClosed) this.previouslyFocused?.focus();
  }
}
