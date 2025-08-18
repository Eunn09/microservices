import { Routes } from '@angular/router';
import { LoginComponent } from './pages/auth/login/login.component';
import { RegisterComponent } from './pages/auth/register/register.component';
import { TaskListComponent } from './pages/tasks/task-list/task-list.component';
import { TaskCreateComponent } from './pages/tasks/task-create/task-create.component';
import { NotFoundComponent } from './pages/page-not-found/page-not-found.component';
import { DashboardComponent } from './pages/dashboard/dasboard.component';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { 
    path: 'tasks', 
    component: TaskListComponent,
    canActivate: [authGuard] // Protege esta ruta
  },
  { 
    path: 'tasks/create', 
    component: TaskCreateComponent,
    canActivate: [authGuard] // Protege esta ruta
  },
  {
    path: 'dashboard',
    component: (DashboardComponent),
    canActivate: [authGuard] // Protege esta ruta
  },
  { path: '404', component: NotFoundComponent },
  { path: '**', redirectTo: '404' }
];