import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { CardModule } from 'primeng/card';
import { InputGroupModule } from 'primeng/inputgroup';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { AuthService } from '@app/core/auth/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css'],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    HttpClientModule,
    ToastModule,
    CardModule,
    InputGroupModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
  ]
})
export class LoginComponent implements OnInit {
  loginForm!: FormGroup;
  isLoading = false;
  show2FA = false;
  requires2FA = false;
  errorMessage = '';
  loginStep = 1; // 1 = credenciales, 2 = 2FA

  constructor(
    private readonly fb: FormBuilder,
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly http: HttpClient
  ) {}

  // Agrega este método en tu ngOnInit, justo después de crear el formulario:

ngOnInit(): void {
  this.loginForm = this.fb.group({
    username: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    totp_code: [''], // Inicialmente sin validadores
    otp: [''] // Para mantener compatibilidad si lo usas en otro lugar
  });

  // AGREGA ESTE BLOQUE - Auto-focus en el campo TOTP cuando se muestre el paso 2
  setTimeout(() => {
    if (this.loginStep === 2) {
      const totpInput = document.getElementById('totp_code');
      if (totpInput) {
        totpInput.focus();
      }
    }
  }, 100);
}

onSubmit() {
  console.log(' Login Step:', this.loginStep);
  console.log(' Form values:', this.loginForm.value);
  
  if (this.loginForm.valid) {
    const username = this.loginForm.value.username;
    const password = this.loginForm.value.password;
    const totpCode = this.loginForm.value.totp_code;

    this.isLoading = true;
    this.errorMessage = '';

    // Si no estamos en el paso de 2FA, primero verificamos credenciales básicas
    if (this.loginStep === 1) {
      console.log(' Verificando credenciales básicas...');
      console.log(' Datos que se envían:', { username, password: '***', otp: '' });
      
      // Intentar login con OTP vacío para verificar si necesita 2FA
      this.authService.login({ username, password, otp: '' }).subscribe({
        next: (response) => {
          console.log(' RESPUESTA EXITOSA (next):', response);
          console.log(' Tipo de response:', typeof response);
          console.log(' Response completo:', JSON.stringify(response, null, 2));
          
          this.isLoading = false;
          
          // Verificar múltiples posibles nombres para el token
          const token = response?.token || response?.access_token || response?.jwt || response?.authToken;
          
          if (token) {
            console.log(' Token encontrado:', token);
            this.handleSuccessfulLogin(token);
          } else {
            console.log(' No token encontrado, posiblemente necesita 2FA');
            // Si no hay token, asumir que necesita 2FA
            this.showTwoFactorForm();
          }
        },
        error: (err) => {
          console.log(' ERROR recibido:', err);
          console.log(' Error status:', err.status);
          console.log(' Error completo:', JSON.stringify(err, null, 2));
          
          this.isLoading = false;
          
          // Verificar diferentes formas en que el servidor puede indicar que necesita 2FA
          const errorMessage = err.error?.intData?.message || err.error?.message || '';
          const errorCode = err.status;
          
          console.log(' Mensaje de error:', errorMessage);
          
          // Si el error menciona OTP, TOTP, 2FA, o es un 401/422, probablemente necesita 2FA
          if (
            errorMessage.toLowerCase().includes('otp') || 
            errorMessage.toLowerCase().includes('totp') ||
            errorMessage.toLowerCase().includes('2fa') ||
            errorMessage.toLowerCase().includes('autenticación') ||
            errorMessage.toLowerCase().includes('código') ||
            errorCode === 422 || // Unprocessable Entity - comúnmente usado para "necesita OTP"
            errorCode === 401    // Unauthorized - también puede indicar que necesita 2FA
          ) {
            console.log(' Error indica que necesita 2FA');
            this.showTwoFactorForm();
          } else {
            // Error real en credenciales
            this.errorMessage = errorMessage || 'Credenciales incorrectas';
            console.log(' Error en credenciales:', this.errorMessage);
          }
        },
        complete: () => {
          console.log(' Observable completado');
        }
      });
    } else if (this.loginStep === 2) {
      console.log(' Verificando código 2FA...');
      console.log(' Enviando con TOTP:', { username, password: '***', otp: totpCode });
      
      // Paso 2: Login completo con TOTP
      this.performLogin(username, password, totpCode);
    }
  } else {
    console.log(' Formulario inválido');
    
    // Marcar campos como touched para mostrar errores
    Object.keys(this.loginForm.controls).forEach(key => {
      const control = this.loginForm.get(key);
      if (control) {
        control.markAsTouched();
      }
    });
    
    // Si estamos en step 2 y el TOTP es inválido, enfocar el campo
    if (this.loginStep === 2) {
      setTimeout(() => {
        const totpInput = document.getElementById('totp_code');
        if (totpInput) {
          totpInput.focus();
        }
      }, 100);
    }
  }
}

// Método auxiliar para mostrar el formulario de 2FA
private showTwoFactorForm() {
  console.log(' Activando formulario 2FA...');
  
  this.requires2FA = true;
  this.show2FA = true;
  this.loginStep = 2;
  
  // Agregar validadores al campo TOTP
  this.loginForm.get('totp_code')?.setValidators([
    Validators.required, 
    Validators.pattern(/^\d{6}$/)
  ]);
  this.loginForm.get('totp_code')?.updateValueAndValidity();
  
  this.errorMessage = 'Ingresa tu código de autenticación de 6 dígitos';
  
  // Auto-focus en el campo TOTP después de que Angular actualice el DOM
  setTimeout(() => {
    console.log(' Intentando enfocar campo TOTP...');
    const totpInput = document.getElementById('totp_code');
    if (totpInput) {
      totpInput.focus();
      console.log(' Campo TOTP enfocado');
    } else {
      console.log(' No se encontró el campo TOTP');
    }
  }, 100);
  
  console.log('📊 Estado después de activar 2FA:');
  console.log('- loginStep:', this.loginStep);
  console.log('- show2FA:', this.show2FA);
  console.log('- requires2FA:', this.requires2FA);
}

  private performLogin(username: string, password: string, otp: string) {
  console.log(' Ejecutando performLogin con OTP:', otp);
  this.isLoading = true;
  
  const loginData = {
    username,
    password,
    otp
  };

  console.log(' Enviando datos completos para 2FA:', { ...loginData, password: '***' });

  this.authService.login(loginData).subscribe({
    next: (response) => {
      console.log(' Login 2FA exitoso:', response);
      this.isLoading = false;
      
      // Buscar token en la respuesta
      const token = response?.token || response?.access_token || response?.jwt || response?.authToken;
      
      if (token) {
        console.log(' Token 2FA encontrado:', token);
        this.handleSuccessfulLogin(token);
      } else {
        console.log(' No se encontró token en respuesta 2FA');
        this.errorMessage = 'Respuesta inesperada del servidor';
      }
    },
    error: (err) => {
      console.log(' Error en login 2FA:', err);
      this.isLoading = false;
      
      const errorMessage = err.error?.intData?.message || err.error?.message || '';
      
      if (errorMessage) {
        this.errorMessage = errorMessage;
      } else {
        this.errorMessage = 'Error al verificar código. Intenta nuevamente.';
      }
      
      console.log(' Mensaje de error 2FA:', this.errorMessage);
      
      // Limpiar y enfocar el campo TOTP
      this.loginForm.get('totp_code')?.setValue('');
      setTimeout(() => {
        const totpInput = document.getElementById('totp_code');
        if (totpInput) {
          totpInput.focus();
        }
      }, 100);
    },
    complete: () => {
      console.log(' Login 2FA completado');
    }
  });
}

  private handleSuccessfulLogin(token: string) {
  console.log(' ENTRANDO A handleSuccessfulLogin');
  console.log(' Token recibido:', token);
  console.log(' Tipo de token:', typeof token);
  console.log(' Longitud del token:', token?.length);
  
  if (!token || token.trim() === '') {
    console.log(' Token vacío o inválido');
    this.errorMessage = 'Token inválido recibido del servidor';
    return;
  }
  
  try {
    // Guardar token
    console.log(' Guardando token en localStorage...');
    localStorage.setItem('token', token);
    
    // Verificar que se guardó
    const savedToken = localStorage.getItem('token');
    console.log(' Token guardado correctamente?', savedToken === token ? 'SÍ' : 'NO');
    console.log(' Token desde localStorage:', savedToken);
    
    // Intentar redirigir
    console.log(' Intentando redirigir a /dashboard...');
    
    this.router.navigate(['/dashboard']).then(
      (success) => {
        console.log('Redirección exitosa:', success);
      },
      (error) => {
        console.log('Error en redirección:', error);
        console.log('Intentando redirección alternativa...');
        
        // Redirección alternativa
        try {
          window.location.href = '/dashboard';
          console.log(' Redirección con window.location.href');
        } catch (windowError) {
          console.log(' Error también con window.location:', windowError);
          
          // Como última opción, mostrar mensaje
          alert('Login exitoso! Redirigiendo manualmente...');
          this.errorMessage = 'Login exitoso. Por favor recarga la página.';
        }
      }
    );
    
  } catch (error) {
    console.log('Error en handleSuccessfulLogin:', error);
    this.errorMessage = 'Error procesando login exitoso';
  }
}
  // Métodos para manejo de teclado y navegación
  focusNextField() {
    const currentElement = document.activeElement as HTMLElement;
    if (currentElement) {
      const form = currentElement.closest('form');
      if (form) {
        const formElements = form.querySelectorAll('input, button, select, textarea');
        const currentIndex = Array.from(formElements).indexOf(currentElement);
        const nextElement = formElements[currentIndex + 1] as HTMLElement;
        if (nextElement) {
          nextElement.focus();
        }
      }
    }
  }

  handlePasswordKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (this.loginStep === 1) {
        this.onSubmit();
      }
    }
  }

  handleTotpKeyDown(event: KeyboardEvent) {
    // Solo permitir números
    if (!/[0-9]/.test(event.key) && !['Backspace', 'Delete', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      this.onSubmit();
    }

    // Auto-submit cuando se ingresen 6 dígitos
    const target = event.target as HTMLInputElement;
    setTimeout(() => {
      if (target.value.length === 6 && /^\d{6}$/.test(target.value)) {
        this.onSubmit();
      }
    }, 100);
  }

  // Método para volver al paso anterior
  backToCredentials() {
    this.show2FA = false;
    this.requires2FA = false;
    this.loginStep = 1;
    this.errorMessage = '';
    this.loginForm.get('totp_code')?.setValue('');
    this.loginForm.get('totp_code')?.clearValidators();
    this.loginForm.get('totp_code')?.updateValueAndValidity();
  }

  // Métodos para botones de prueba (desarrollo)
  fillTestData() {
    this.loginForm.patchValue({
      username: 'testuser',
      password: 'testpass123'
    });
  }

  clearForm() {
    this.loginForm.reset();
    this.errorMessage = '';
    this.backToCredentials();
  }

  // Navegar a registro
  goToRegister() {
    this.router.navigate(['/register']); // Cambia por tu ruta de registro
  }

  // Getters para validación y errores
  get username() { 
    return this.loginForm.get('username'); 
  }
  
  get password() { 
    return this.loginForm.get('password'); 
  }

  get totpCode() { 
    return this.loginForm.get('totp_code'); 
  }

  get usernameErrors() {
    const control = this.username;
    if (control?.touched && control.errors) {
      if (control.errors['required']) return 'Usuario obligatorio';
      if (control.errors['minlength']) return 'Mínimo 3 caracteres';
    }
    return null;
  }

  get passwordErrors() {
    const control = this.password;
    if (control?.touched && control.errors) {
      if (control.errors['required']) return 'Contraseña obligatoria';
      if (control.errors['minlength']) return 'Mínimo 8 caracteres';
    }
    return null;
  }

  get totpErrors() {
    const control = this.totpCode;
    if (control?.touched && control.errors) {
      if (control.errors['required']) return 'Código obligatorio';
      if (control.errors['pattern']) return 'Debe ser un código de 6 dígitos';
    }
    return null;
  }

  // Alias para mantener compatibilidad con el HTML
  get otpErrors() {
    return this.totpErrors;
  }
}