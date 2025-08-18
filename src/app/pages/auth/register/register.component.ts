import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule} from '@angular/forms';
import { Router } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { CardModule } from 'primeng/card';
import { InputGroupModule } from 'primeng/inputgroup';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import * as QRCode from 'qrcode';
import { AuthService } from '@app/core/auth/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css'],
  providers: [MessageService],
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
export class RegisterComponent implements OnInit, OnDestroy {
  registerForm!: FormGroup;
  isLoading = false;
  showQr = false;
  qrCode = '';
  secret = '';
  errorMessage = '';
  
  // Auto-redirect functionality
  showAutoRedirect = false;
  autoRedirectTimer = 10;
  private autoRedirectInterval?: any;

  constructor(
    private readonly fb: FormBuilder, 
    private readonly http: HttpClient,
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly messageService: MessageService
  ) {}

  ngOnDestroy(): void {
    this.cancelAutoRedirect();
  }

  ngOnInit(): void {
    this.registerForm = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(3)]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      status: ['active', [Validators.required]]
    });
  }
  
  onSubmit() {
    if (this.registerForm.valid) {
      this.isLoading = true;
      this.errorMessage = '';

      this.authService.registerUser(this.registerForm.value).subscribe({
        next: (res) => {
          console.log('Respuesta del registro:', res); // Para debugging
          this.isLoading = false;
          
          if (res.qrcode && res.secret) {
            this.showQr = true;
            this.qrCode = res.qrcode;
            this.secret = res.secret;
            
            // Mostrar toast de éxito
            this.messageService.add({
              severity: 'success',
              summary: 'Registro Exitoso',
              detail: 'Usuario creado correctamente. Configura tu 2FA.'
            });
            
            // Opcional: Auto-redirect después de 10 segundos
            // this.startAutoRedirectTimer();
          } else {
            this.errorMessage = 'Error: No se recibió el código QR del servidor';
          }
        },
        error: (err) => {
          this.isLoading = false;
          console.error('Error en el registro:', err);
          
          // Manejo mejorado de errores
          if (err.error && err.error.intData && err.error.intData.message) {
            this.errorMessage = err.error.intData.message;
          } else {
            this.errorMessage = 'Error al registrar usuario. Intenta nuevamente.';
          }
        }
      });
    } else {
      Object.keys(this.registerForm.controls).forEach(key => {
        this.registerForm.get(key)?.markAsTouched();
      });
    }
  }

  testQr() {
    const username = this.registerForm.value.username;
    if (!username) {
      this.errorMessage = 'Por favor ingresa un nombre de usuario primero';
      return;
    }

    this.showQr = !this.showQr;
    if (this.showQr) {
      this.authService.generateQr(username).subscribe({
        next: (res) => {
          console.log('Respuesta del QR:', res); // Para debugging
          
          if (res.qrcode && res.secret) {
            this.qrCode = res.qrcode;
            this.secret = res.secret;
            this.errorMessage = '';
          } else {
            this.errorMessage = 'Error: No se pudo generar el código QR';
            this.showQr = false;
          }
        },
        error: (err) => {
          console.error('Error al generar QR:', err);
          this.showQr = false;
          
          if (err.error && err.error.intData && err.error.intData.message) {
            this.errorMessage = err.error.intData.message;
          } else {
            this.errorMessage = 'Error al generar código QR';
          }
        }
      });
    }
  }

  // Navegación al login
  goToLogin() {
    this.messageService.add({
      severity: 'info',
      summary: 'Redirigiendo',
      detail: 'Yendo al login...'
    });
    
    setTimeout(() => {
      this.router.navigate(['/login']);
    }, 500);
  }

  // Descargar código QR
  downloadQrCode() {
    if (this.qrCode) {
      // Crear un elemento link para descargar
      const link = document.createElement('a');
      link.href = this.qrCode;
      link.download = `qr-code-${this.registerForm.value.username}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      this.messageService.add({
        severity: 'info',
        summary: 'Descarga',
        detail: 'Código QR descargado'
      });
    }
  }

  // Auto-redirect timer (opcional)
  startAutoRedirectTimer() {
    this.showAutoRedirect = true;
    this.autoRedirectTimer = 10;
    
    this.autoRedirectInterval = setInterval(() => {
      this.autoRedirectTimer--;
      if (this.autoRedirectTimer <= 0) {
        this.goToLogin();
      }
    }, 1000);
  }

  cancelAutoRedirect() {
    if (this.autoRedirectInterval) {
      clearInterval(this.autoRedirectInterval);
      this.autoRedirectInterval = undefined;
    }
    this.showAutoRedirect = false;
  }

  backToRegister() {
    this.cancelAutoRedirect();
    this.showQr = false;
    this.registerForm.reset();
    this.errorMessage = '';
    this.qrCode = '';
    this.secret = '';
  }

  async copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.messageService.add({
        severity: 'success',
        summary: 'Copiado',
        detail: 'Texto copiado al portapapeles'
      });
    } catch (err) {
      console.error('Error al copiar al portapapeles', err);
      // Fallback para navegadores que no soporten clipboard API
      const textArea = document.createElement('textarea');
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      
      this.messageService.add({
        severity: 'info',
        summary: 'Copiado',
        detail: 'Texto copiado (método alternativo)'
      });
    }
  }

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
      this.onSubmit();
    }
  }

  // Getters para validación
  get username() { 
    return this.registerForm.get('username'); 
  }
  
  get password() { 
    return this.registerForm.get('password'); 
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
}