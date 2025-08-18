import { Component, OnInit, ViewChild, OnDestroy } from '@angular/core';
import { AuthService } from '@app/core/auth/auth.service';
import { CommonModule } from '@angular/common';
import { BaseChartDirective } from 'ng2-charts';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { Chart, ChartConfiguration, ChartData, ChartEvent, ChartType, registerables } from 'chart.js';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

// Registrar Chart.js components
Chart.register(...registerables);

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

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
  standalone: true,
  imports: [
    CommonModule,
    BaseChartDirective,
    HttpClientModule,
    FormsModule
  ]
})
export class DashboardComponent implements OnInit, OnDestroy {
  @ViewChild(BaseChartDirective) chart?: BaseChartDirective;

  logs: LogEntry[] = [];
  isLoading = false;
  error: string | null = null;

  // Filtros
  filters: LogFilters = {};
  availableMethods: string[] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
  availablePaths: string[] = [];
  availableTypes: string[] = [];

  // Métricas básicas
  totalLogs: number = 0;
  responseTimeAvg: number = 0;
  responseTimeMin: number = 0;
  responseTimeMax: number = 0;
  mostUsedApi: string = 'N/A';
  leastUsedApi: string = 'N/A';

  // Datos simplificados para las gráficas en el template
  statusLabels: string[] = [];
  statusData: number[] = [];
  pathLabels: string[] = [];
  pathData: number[] = [];

  // Datos para gráficos de status codes
  public statusChartData: ChartData<'doughnut'> = {
    labels: [],
    datasets: [{
      data: [],
      backgroundColor: [
        '#28a745', // 200
        '#17a2b8', // 201
        '#ffc107', // 400, 404
        '#fd7e14', // 401
        '#dc3545', // 500
        '#6c757d'  // otros
      ],
      borderWidth: 2,
      borderColor: '#fff'
    }]
  };

  public statusChartOptions: ChartConfiguration<'doughnut'>['options'] = {
    responsive: true,
    plugins: {
      legend: {
        position: 'bottom'
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const percentage = ((context.parsed / this.totalLogs) * 100).toFixed(1);
            return `${context.label}: ${context.parsed} (${percentage}%)`;
          }
        }
      }
    }
  };

  public statusChartType: 'doughnut' = 'doughnut';

  // Datos para gráficos de paths más usados
  public pathChartData: ChartData<'bar'> = {
    labels: [],
    datasets: [{
      label: 'Requests',
      data: [],
      backgroundColor: '#667eea',
      borderColor: '#5a6fd8',
      borderWidth: 1
    }]
  };

  public pathChartOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    scales: {
      y: {
        beginAtZero: true
      }
    },
    plugins: {
      legend: {
        display: false
      }
    }
  };

  public pathChartType: 'bar' = 'bar';

  // Datos para gráfico de métodos HTTP
  public methodChartData: ChartData<'pie'> = {
    labels: [],
    datasets: [{
      data: [],
      backgroundColor: [
        '#28a745', // GET
        '#007bff', // POST
        '#ffc107', // PUT
        '#dc3545', // DELETE
        '#6f42c1', // PATCH
        '#17a2b8'  // otros
      ]
    }]
  };

  public methodChartOptions: ChartConfiguration<'pie'>['options'] = {
    responsive: true,
    plugins: {
      legend: {
        position: 'bottom'
      }
    }
  };

  public methodChartType: 'pie' = 'pie';

  constructor(
    private readonly authService: AuthService, 
    private readonly http: HttpClient,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.loadLogs();
  }

  ngOnDestroy(): void {
    // Cleanup si es necesario
  }

  loadLogs(filters?: LogFilters): void {
    this.isLoading = true;
    this.error = null;

    this.authService.getLogs(filters).subscribe({
      next: (response: LogResponse) => {
        this.isLoading = false;
        
        if (response.status === 'success') {
          this.logs = Array.isArray(response.data) ? response.data : [];
          this.extractFilterOptions();
          this.calculateMetrics();
          this.updateCharts();
          console.log('Logs cargados:', this.logs);
        } else {
          this.error = response.message || 'Error desconocido';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.error = 'Error al cargar los logs. Verifica la conexión con el servidor.';
        console.error("Error cargando logs:", err);
      }
    });
  }

  private extractFilterOptions(): void {
    // Extraer paths únicos
    this.availablePaths = [...new Set(
      this.logs.map(log => log.path).filter((path): path is string => !!path)
    )].sort();

    // Extraer types únicos
    this.availableTypes = [...new Set(
      this.logs.map(log => log.type).filter((type): type is string => !!type)
    )].sort();
  }

  onFiltersChange(): void {
    this.loadLogs(this.filters);
  }

  clearFilters(): void {
    this.filters = {};
    this.loadLogs();
  }

  refreshLogs(): void {
    this.loadLogs(this.filters);
  }

  calculateMetrics(): void {
    if (!this.logs || this.logs.length === 0) {
      this.resetMetrics();
      return;
    }

    this.totalLogs = this.logs.length;

    // Response times (si existe response_time)
    const responseTimes = this.logs
      .map(log => log.response_time || 0)
      .filter(time => time > 0);

    if (responseTimes.length > 0) {
      this.responseTimeMin = Math.min(...responseTimes);
      this.responseTimeMax = Math.max(...responseTimes);
      this.responseTimeAvg = Math.round(
        responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
      );
    } else {
      this.responseTimeMin = 0;
      this.responseTimeMax = 0;
      this.responseTimeAvg = 0;
    }

    // APIs más y menos usadas (por path)
    const pathCounts = this.logs.reduce((acc: Record<string, number>, log: LogEntry) => {
      const path = log.path || 'desconocido';
      acc[path] = (acc[path] || 0) + 1;
      return acc;
    }, {});

    const sortedPaths = Object.entries(pathCounts)
      .sort(([, a], [, b]) => b - a);

    this.mostUsedApi = sortedPaths[0]?.[0] || 'N/A';
    this.leastUsedApi = sortedPaths[sortedPaths.length - 1]?.[0] || 'N/A';
  }

  private resetMetrics(): void {
    this.totalLogs = 0;
    this.responseTimeAvg = 0;
    this.responseTimeMin = 0;
    this.responseTimeMax = 0;
    this.mostUsedApi = 'N/A';
    this.leastUsedApi = 'N/A';
  }

  updateCharts(): void {
    this.updateStatusChart();
    this.updatePathChart();
    this.updateMethodChart();
  }

  goToTasks() {
    this.router.navigate(['/task-list']);
  }

  private updateStatusChart(): void {
    // Status codes
    const statusCounts = this.logs.reduce((acc: Record<string, number>, log: LogEntry) => {
      const status = String(log.status || 'desconocido');
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});

    // Actualizar datos para Chart.js completo
    this.statusChartData = {
      labels: Object.keys(statusCounts).map(status => `HTTP ${status}`),
      datasets: [{
        data: Object.values(statusCounts),
        backgroundColor: this.getStatusColors(Object.keys(statusCounts)),
        borderWidth: 2,
        borderColor: '#fff'
      }]
    };

    // Actualizar datos simplificados para template
    this.statusLabels = Object.keys(statusCounts).map(status => `HTTP ${status}`);
    this.statusData = Object.values(statusCounts);

    this.chart?.update();
  }

  private updatePathChart(): void {
    // Top 10 paths más usados
    const pathCounts = this.logs.reduce((acc: Record<string, number>, log: LogEntry) => {
      const path = log.path || 'desconocido';
      acc[path] = (acc[path] || 0) + 1;
      return acc;
    }, {});

    const sortedPaths = Object.entries(pathCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10);

    // Actualizar datos para Chart.js completo
    this.pathChartData = {
      labels: sortedPaths.map(([path]) => path),
      datasets: [{
        label: 'Requests',
        data: sortedPaths.map(([, count]) => count),
        backgroundColor: '#667eea',
        borderColor: '#5a6fd8',
        borderWidth: 1
      }]
    };

    // Actualizar datos simplificados para template
    this.pathLabels = sortedPaths.map(([path]) => path);
    this.pathData = sortedPaths.map(([, count]) => count);
  }

  private updateMethodChart(): void {
    // HTTP Methods
    const methodCounts = this.logs.reduce((acc: Record<string, number>, log: LogEntry) => {
      const method = log.method || 'desconocido';
      acc[method] = (acc[method] || 0) + 1;
      return acc;
    }, {});

    this.methodChartData = {
      labels: Object.keys(methodCounts),
      datasets: [{
        data: Object.values(methodCounts),
        backgroundColor: [
          '#28a745', // GET
          '#007bff', // POST
          '#ffc107', // PUT
          '#dc3545', // DELETE
          '#6f42c1', // PATCH
          '#17a2b8'  // otros
        ]
      }]
    };
  }

  private getStatusColors(statusCodes: string[]): string[] {
    const colorMap: Record<string, string> = {
      '200': '#28a745',
      '201': '#20c997',
      '400': '#ffc107',
      '401': '#fd7e14',
      '404': '#ffc107',
      '500': '#dc3545',
      'default': '#6c757d'
    };

    return statusCodes.map(status => 
      colorMap[status] || colorMap['default']
    );
  }

  // Eventos de gráficos
  public chartClicked({ event, active }: { event?: ChartEvent, active?: {}[] }): void {
    console.log(event, active);
  }

  public chartHovered({ event, active }: { event?: ChartEvent, active?: {}[] }): void {
    console.log(event, active);
  }

  // Utilidades
  formatNumber(num: number): string {
    return num.toLocaleString();
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleString();
  }

  getStatusClass(status: number): string {
    if (status >= 200 && status < 300) return 'status-success';
    if (status === 404) return 'status-warning';
    if (status >= 400 && status < 500) return 'status-warning';
    if (status >= 500) return 'status-error';
    return 'status-default';
  }
}