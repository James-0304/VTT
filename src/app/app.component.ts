import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { QbNavbarComponent } from './shared/components/qb-navbar.component';
import { QbToastHostComponent } from './shared/components/qb-toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, QbNavbarComponent, QbToastHostComponent],
  template: `
    @if (!isRoomRoute()) {
      <qb-navbar />
    }
    <main>
      <router-outlet />
    </main>
    <qb-toast-host />
  `,
})
export class AppComponent {
  private readonly router = inject(Router);

  isRoomRoute(): boolean {
    return this.router.url.startsWith('/room/');
  }
}
