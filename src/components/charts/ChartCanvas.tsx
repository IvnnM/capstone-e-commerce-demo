import { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type ChartData,
  type ChartOptions,
} from 'chart.js';

Chart.register(
  LineController,
  BarController,
  DoughnutController,
  LineElement,
  PointElement,
  BarElement,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

Chart.defaults.font.family =
  "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";
Chart.defaults.color = '#4b5563';
Chart.defaults.animation = false;

export interface ChartCanvasProps {
  type: 'line' | 'bar' | 'doughnut';
  data: ChartData;
  options?: ChartOptions;
  ariaLabel: string;
  testId: string;
}

/**
 * Thin Chart.js 4 wrapper: registers only the controllers/elements/scales the
 * dashboard needs, creates the chart on mount, updates it on prop changes, and
 * destroys it on unmount. The canvas exposes role="img" plus an aria label;
 * every chart also has a text summary alongside it in the dashboard.
 */
export function ChartCanvas({
  type,
  data,
  options,
  ariaLabel,
  testId,
}: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const config = { type, data, options } as ChartConfiguration;
    const chart = new Chart(canvas, config);
    chartRef.current = chart;

    return () => {
      chart.destroy();
      chartRef.current = null;
    };
    // The chart instance is recreated only when the chart type changes;
    // data/options updates are applied in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.data = data as Chart['data'];
    chart.options = options ?? {};
    chart.update();
  }, [data, options]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={ariaLabel}
      data-testid={testId}
    />
  );
}
