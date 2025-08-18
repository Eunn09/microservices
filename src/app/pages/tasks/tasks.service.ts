import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

// Interfaces basadas en tu backend
export interface Task {
  id?: number;
  name: string;
  description: string;
  created_at: string;
  dead_line: string;
  status: string;
  is_alive: boolean;
  created_by: string;
}

export interface TaskResponse {
  statusCode: number;
  intData: {
    message: string;
    data?: Task | Task[];
  };
}

@Injectable({
  providedIn: 'root'
})
export class TasksService {
  private readonly apiUrl = 'http://localhost:5000'; // URL de tu API Gateway

  constructor(private readonly http: HttpClient) {}

  private getHeaders(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    });
    return { headers };
  }

  getAllTasks(): Observable<TaskResponse> {
    return this.http.get<TaskResponse>(`${this.apiUrl}/task/tasks`, this.getHeaders());
  }

  getTaskById(taskId: number): Observable<TaskResponse> {
    return this.http.get<TaskResponse>(`${this.apiUrl}/task/tasks/${taskId}`, this.getHeaders());
  }

  getTasksByCreator(createdBy: string): Observable<TaskResponse> {
    return this.http.get<TaskResponse>(`${this.apiUrl}/task/tasks/user/${createdBy}`, this.getHeaders());
  }

  createTask(task: Task): Observable<TaskResponse> {
    return this.http.post<TaskResponse>(`${this.apiUrl}/task/register_task`, task, this.getHeaders());
  }

  updateTask(taskId: number, task: Task): Observable<TaskResponse> {
    return this.http.put<TaskResponse>(`${this.apiUrl}/task/tasks/${taskId}`, task, this.getHeaders());
  }

  enableTask(taskId: number): Observable<TaskResponse> {
    return this.http.put<TaskResponse>(`${this.apiUrl}/task/tasks/${taskId}/enable`, {}, this.getHeaders());
  }

  disableTask(taskId: number): Observable<TaskResponse> {
    return this.http.put<TaskResponse>(`${this.apiUrl}/task/tasks/${taskId}/disable`, {}, this.getHeaders());
  }

  getCurrentUserTasks(): Observable<TaskResponse> {
    const username = localStorage.getItem('username');
    if (!username) {
      throw new Error('Usuario no autenticado');
    }
    return this.getTasksByCreator(username);
  }
}
