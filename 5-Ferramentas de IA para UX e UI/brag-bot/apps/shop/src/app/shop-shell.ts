import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-shop-shell',
  imports: [RouterModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class ShopShell {
  protected title = 'Nx Shop Demo';
}
