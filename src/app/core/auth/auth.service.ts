import { Injectable } from '@angular/core';
import { HttpClient, HttpParams} from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

interface BackendResponse {
  statusCode: number;
  intData: {
    message: string;
    data?: {
      qr_code: string;
      secret: string;
    };
    token?: string;
  };
}

interface RegisterResponse {
  qrcode: string;
  secret: string;
  message: string;
}

interface QrResponse {
  qrcode: string;
  secret: string;
  message: string;
}

interface LogEntry {
  type?: string;
  method?: string;
  path?: string;
  remote_addr?: string;
  timestamp?: string;
  status?: number;
  response_time?: number;
}

interface LogResponse {
  status: string;
  message: string;
  count: number;
  data: LogEntry[];
}

interface LogFilters {
  type?: string;
  method?: string;
  path?: string;
  remote_addr?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = 'http://localhost:5000'; // Ajusta según tu configuración

  constructor(private http: HttpClient) {}

  isAuthenticated(): boolean {
  const token = localStorage.getItem('token');
  return !!token; // Devuelve true si existe token
}

  registerUser(userData: any): Observable<RegisterResponse> {
    return this.http.post<BackendResponse>(`${this.apiUrl}/auth/register_user`, userData)
      .pipe(
        map(response => ({
          qrcode: response.intData.data?.qr_code || '',
          secret: response.intData.data?.secret || '',
          message: response.intData.message
        }))
      );
  }

  generateQr(username: string): Observable<QrResponse> {
    return this.http.get<BackendResponse>(`${this.apiUrl}/auth/generate-qr/${username}`)
      .pipe(
        map(response => ({
          qrcode: response.intData.data?.qr_code || '',
          secret: response.intData.data?.secret || '',
          message: response.intData.message
        }))
      );
  }

  login(credentials: any): Observable<any> {
  return this.http.post<BackendResponse>(`${this.apiUrl}/auth/login`, credentials)
    .pipe(
      map(response => {
        const token = response.intData.token;
        if (token) {
          localStorage.setItem('token', token); // Guarda token
        }
        return {
          token,
          message: response.intData.message
        };
      })
    );

  }

  getLogs(): Observable<LogResponse>;
  // Nuevo método con parámetros
  getLogs(filters?: LogFilters): Observable<LogResponse>;
  // Implementación
  getLogs(filters?: LogFilters): Observable<LogResponse> {
    let params = new HttpParams();

    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value.trim() !== '') {
          params = params.set(key, value);
        }
      });
    }

    return this.http.get<LogResponse>(`${this.apiUrl}/logs`, { params });
  }


}