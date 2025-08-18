import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';

@Component({
  standalone: true,
  imports: [RouterLink, ButtonModule, CardModule],
  template: `
    <div class="not-found-container">
      <p-card>
        <h1>404 - Página no encontrada</h1>
        <p-button 
          label="Volver al inicio" 
          icon="pi pi-home" 
          routerLink="/"
          styleClass="p-button-primary">
        </p-button>
      </p-card>
    </div>
  `,
  styles: [`
    .not-found-container {
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      background-color: #f5f5f5;
    }
    h1 {
      color: var(--primary-color);
      margin-bottom: 2rem;
    }
  `]
})
export class NotFoundComponent {}
