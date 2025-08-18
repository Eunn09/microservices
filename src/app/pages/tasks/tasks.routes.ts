import { Routes } from '@angular/router';
import { TaskListComponent } from './task-list/task-list.component';
import { TaskCreateComponent } from './task-create/task-create.component';

export const TASK_ROUTES: Routes = [
  { 
    path: '', // Ruta base: /tasks/
    component: TaskListComponent 
  },
  { 
    path: 'create', // Ruta: /tasks/create
    component: TaskCreateComponent 
  }
];