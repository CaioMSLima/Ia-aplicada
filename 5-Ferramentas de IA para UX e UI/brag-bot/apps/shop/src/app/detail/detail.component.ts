import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BragService } from '../brag.service';

@Component({
  selector: 'app-detail',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './detail.component.html',
})
export class DetailComponent {
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  private readonly service = inject(BragService);
  readonly brag = computed(() =>
    this.service.brags().find((item) => item.id === this.params()?.get('id')),
  );
}
