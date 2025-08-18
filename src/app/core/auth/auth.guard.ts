import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // ✅ Cambiado de isLoggedIn() a isAuthenticated()
  if (authService.isAuthenticated()) {
    return true;
  } else {
    // Opcional: guardar la URL a la que intentaba acceder
    const returnUrl = state.url;
    router.navigate(['/login'], { queryParams: { returnUrl } });
    return false;
  }
};