import { useMemo } from 'react';
import type { ChartData, ChartOptions } from 'chart.js';
import { formatPeso } from '../../data/shop';
import type {
  ProvinceRevenue,
  SalesTrendPoint,
  TopProduct,
} from '../../types/entities';
import { ChartCanvas } from '../../components/charts/ChartCanvas';

interface DashboardChartsProps {
  salesTrend: SalesTrendPoint[];
  provinceRevenue: ProvinceRevenue[];
  topProducts: TopProduct[];
}

const PROVINCE_COLORS = [
  '#003366',
  '#056174',
  '#2d8d79',
  '#5aa9a0',
  '#a7d8cf',
] as const;

function formatShare(share: number, total: number): string {
  if (total <= 0 || share <= 0) return '0%';
  return `${share.toFixed(1)}%`;
}

/**
 * Dashboard charts with accessible text summaries. Each section renders a
 * Chart.js canvas plus the same values as text rows, and an explicit empty
 * note when there is no revenue to plot.
 */
export function DashboardCharts({
  salesTrend,
  provinceRevenue,
  topProducts,
}: DashboardChartsProps) {
  const trendTotal = useMemo(
    () => salesTrend.reduce((sum, point) => sum + point.revenue, 0),
    [salesTrend],
  );
  const provinceTotal = useMemo(
    () => provinceRevenue.reduce((sum, row) => sum + row.revenue, 0),
    [provinceRevenue],
  );

  const lineData = useMemo<ChartData<'line'>>(
    () => ({
      labels: salesTrend.map((point) => point.label),
      datasets: [
        {
          label: 'Monthly revenue',
          data: salesTrend.map((point) => point.revenue),
          borderColor: '#2d8d79',
          backgroundColor: 'rgba(45, 141, 121, 0.16)',
          pointBackgroundColor: '#056174',
          pointBorderColor: '#ffffff',
          pointRadius: 3,
          borderWidth: 2.5,
          tension: 0.32,
          fill: true,
        },
      ],
    }),
    [salesTrend],
  );

  const lineOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) =>
              `${context.dataset.label ?? 'Revenue'}: ${formatPeso(
                Number(context.parsed.y ?? 0),
              )}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 11 } },
        },
        y: {
          beginAtZero: true,
          grid: { color: 'rgba(2, 58, 74, 0.08)' },
          ticks: {
            font: { size: 11 },
            callback: (value) => formatPeso(Number(value)),
          },
        },
      },
    }),
    [],
  );

  const doughnutData = useMemo<ChartData<'doughnut'>>(
    () => ({
      labels: provinceRevenue.map((row) => row.province),
      datasets: [
        {
          label: 'Revenue by province',
          data: provinceRevenue.map((row) => row.revenue),
          backgroundColor: [...PROVINCE_COLORS],
          borderColor: '#ffffff',
          borderWidth: 2,
          hoverOffset: 4,
        },
      ],
    }),
    [provinceRevenue],
  );

  const doughnutOptions = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '58%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 10,
            padding: 12,
            font: { size: 11 },
          },
        },
        tooltip: {
          callbacks: {
            label: (context) =>
              `${context.label}: ${formatPeso(Number(context.parsed ?? 0))}`,
          },
        },
      },
    }),
    [],
  );

  const barData = useMemo<ChartData<'bar'>>(
    () => ({
      labels: topProducts.map((product) => product.name),
      datasets: [
        {
          label: 'Units sold',
          data: topProducts.map((product) => product.units),
          backgroundColor: '#056174',
          hoverBackgroundColor: '#2d8d79',
          borderRadius: 6,
          barThickness: 18,
        },
      ],
    }),
    [topProducts],
  );

  const barOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const index = context.dataIndex;
              const product = topProducts[index];
              const units = Number(context.parsed.x ?? 0);
              if (!product) return `${units} units`;
              return `${units} units · ${formatPeso(product.revenue)}`;
            },
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { precision: 0, font: { size: 11 } },
          grid: { color: 'rgba(2, 58, 74, 0.08)' },
        },
        y: {
          grid: { display: false },
          ticks: { font: { size: 11 } },
        },
      },
    }),
    [topProducts],
  );

  return (
    <div className="dashboard-charts-grid">
      <section
        className="dashboard-panel chart-panel chart-panel-wide"
        data-testid="sales-trend-chart"
        aria-labelledby="sales-trend-heading"
      >
        <header className="panel-heading">
          <div>
            <span className="dashboard-eyebrow">Last 12 months</span>
            <h2 id="sales-trend-heading">Sales trend</h2>
          </div>
          <p className="panel-note">Monthly revenue · Declined orders excluded</p>
        </header>

        <div className="chart-canvas-wrap chart-canvas-line">
          <ChartCanvas
            type="line"
            data={lineData}
            options={lineOptions}
            ariaLabel="Line chart of monthly sales revenue for the last 12 months"
            testId="sales-trend-canvas"
          />
        </div>
        {trendTotal <= 0 ? (
          <p className="chart-empty" data-testid="sales-trend-empty">
            No sales yet.
          </p>
        ) : null}

        <ol className="chart-summary-list chart-summary-trend" aria-label="Monthly sales summary">
          {salesTrend.map((point, index) => (
            <li
              key={point.monthKey}
              className="chart-summary-row"
              data-testid={`sales-trend-month-${index}`}
            >
              <span className="summary-label">{point.label}</span>{' '}
              <span className="summary-value">{formatPeso(point.revenue)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="dashboard-panel chart-panel"
        data-testid="province-revenue-chart"
        aria-labelledby="province-revenue-heading"
      >
        <header className="panel-heading">
          <div>
            <span className="dashboard-eyebrow">By province</span>
            <h2 id="province-revenue-heading">Revenue by province</h2>
          </div>
        </header>

        <div className="chart-canvas-wrap chart-canvas-doughnut">
          <ChartCanvas
            type="doughnut"
            data={doughnutData}
            options={doughnutOptions}
            ariaLabel="Doughnut chart of revenue share across the five Region IV-A provinces"
            testId="province-revenue-canvas"
          />
        </div>
        {provinceTotal <= 0 ? (
          <p className="chart-empty" data-testid="province-revenue-empty">
            No revenue yet.
          </p>
        ) : null}

        <ul className="chart-summary-list" aria-label="Province revenue summary">
          {provinceRevenue.map((row) => (
            <li
              key={row.province}
              className="chart-summary-row"
              data-testid={`province-revenue-${row.province}`}
            >
              <span className="summary-label">{row.province}</span>{' '}
              <span className="summary-value">{formatPeso(row.revenue)}</span>{' '}
              <span className="summary-share">
                ({formatShare(row.share, provinceTotal)})
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="dashboard-panel chart-panel chart-panel-full"
        data-testid="top-products-chart"
        aria-labelledby="top-products-heading"
      >
        <header className="panel-heading">
          <div>
            <span className="dashboard-eyebrow">Best sellers</span>
            <h2 id="top-products-heading">Top products</h2>
          </div>
          <p className="panel-note">Top 5 by units sold</p>
        </header>

        <div className="chart-canvas-wrap chart-canvas-bar">
          <ChartCanvas
            type="bar"
            data={barData}
            options={barOptions}
            ariaLabel="Horizontal bar chart of the top five products by units sold"
            testId="top-products-canvas"
          />
        </div>
        {topProducts.length === 0 ? (
          <p className="chart-empty" data-testid="top-products-empty">
            No product sales yet.
          </p>
        ) : null}

        <ol className="chart-summary-list" aria-label="Top products summary">
          {topProducts.map((product, index) => (
            <li
              key={product.productId}
              className="chart-summary-row"
              data-testid={`top-product-${index}`}
            >
              <span className="summary-rank">{index + 1}.</span>{' '}
              <span className="summary-label">{product.name}</span>{' '}
              <span className="summary-value">
                {product.units} {product.units === 1 ? 'unit' : 'units'}
              </span>{' '}
              <span className="summary-share">
                ({formatPeso(product.revenue)})
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
