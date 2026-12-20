import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { PersonnelShell } from '../../components/personnel/PersonnelShell';
import { getDashboardData, type DashboardData } from '../../data/analytics';
import { getProductStatus } from '../../data/products';
import { formatPeso, getOrders, getProducts } from '../../data/shop';
import '../../styles/capstone/personnel.css';
import './dashboard.css';

const DashboardCharts = lazy(() =>
  import('./DashboardCharts').then((module) => ({
    default: module.DashboardCharts,
  })),
);

const ProvinceChoroplethMap = lazy(
  () => import('../../components/maps/ProvinceChoroplethMap'),
);

function statusClass(stock: number): string {
  return stock === 0 ? 'status-out' : 'status-low';
}

/**
 * Personnel dashboard overview: five live stat cards, Chart.js summaries,
 * a low-stock table, and the offline-first Province IV-A revenue map.
 */
export default function DashboardPage() {
  const [data] = useState<DashboardData>(() =>
    getDashboardData(getOrders(), getProducts(), new Date()),
  );

  return (
    <PersonnelShell>
      <div className="dashboard-content" data-testid="dashboard-page">
        <header className="dashboard-intro">
          <div>
            <span className="dashboard-eyebrow">Personnel workspace</span>
            <h2>Dashboard overview</h2>
            <p>
              Live snapshot of sales, fulfillment, inventory alerts, and
              regional revenue for DKAT Store.
            </p>
          </div>
          <Link
            className="dashboard-refresh-link"
            to="/dashboard/transactions?tab=pending"
          >
            <i className="bi bi-receipt" aria-hidden="true" /> Review pending
            orders
          </Link>
        </header>

        <section className="stat-grid" aria-label="Dashboard totals">
          <article
            className="stat-card stat-card-neutral"
            data-testid="stat-transactions"
          >
            <span className="stat-icon" aria-hidden="true">
              <i className="bi bi-receipt-cutoff" />
            </span>
            <div className="stat-body">
              <span className="stat-label">Total Transactions</span>
              <strong
                className="stat-value"
                data-testid="stat-transactions-value"
              >
                {data.stats.totalTransactions}
              </strong>
              <span className="stat-caption">All stored orders</span>
            </div>
          </article>

          <article
            className="stat-card stat-card-revenue"
            data-testid="stat-revenue"
          >
            <span className="stat-icon" aria-hidden="true">
              <i className="bi bi-cash-coin" />
            </span>
            <div className="stat-body">
              <span className="stat-label">Total Revenue</span>
              <strong className="stat-value" data-testid="stat-revenue-value">
                {formatPeso(data.stats.totalRevenue)}
              </strong>
              <span className="stat-caption">Excludes Declined orders</span>
            </div>
          </article>

          <Link
            className="stat-card stat-card-link stat-card-pending"
            to="/dashboard/transactions?tab=pending"
            data-testid="stat-pending-link"
          >
            <span className="stat-icon" aria-hidden="true">
              <i className="bi bi-hourglass-split" />
            </span>
            <div className="stat-body">
              <span className="stat-label">Pending Orders</span>
              <strong className="stat-value" data-testid="stat-pending-value">
                {data.stats.pending}
              </strong>
              <span className="stat-caption">Awaiting confirmation</span>
            </div>
            <i className="bi bi-arrow-right stat-arrow" aria-hidden="true" />
          </Link>

          <Link
            className="stat-card stat-card-link stat-card-to-ship"
            to="/dashboard/transactions?tab=to-ship"
            data-testid="stat-to-ship-link"
          >
            <span className="stat-icon" aria-hidden="true">
              <i className="bi bi-truck" />
            </span>
            <div className="stat-body">
              <span className="stat-label">To Ship</span>
              <strong className="stat-value" data-testid="stat-to-ship-value">
                {data.stats.toShip}
              </strong>
              <span className="stat-caption">Ready for delivery</span>
            </div>
            <i className="bi bi-arrow-right stat-arrow" aria-hidden="true" />
          </Link>

          <Link
            className="stat-card stat-card-link stat-card-delivered"
            to="/dashboard/transactions?tab=delivered"
            data-testid="stat-delivered-link"
          >
            <span className="stat-icon" aria-hidden="true">
              <i className="bi bi-check2-circle" />
            </span>
            <div className="stat-body">
              <span className="stat-label">Delivered</span>
              <strong
                className="stat-value"
                data-testid="stat-delivered-value"
              >
                {data.stats.delivered}
              </strong>
              <span className="stat-caption">Completed orders</span>
            </div>
            <i className="bi bi-arrow-right stat-arrow" aria-hidden="true" />
          </Link>
        </section>

        <Suspense
          fallback={
            <div className="dashboard-panel map-message" role="status">
              Loading charts…
            </div>
          }
        >
          <DashboardCharts
            salesTrend={data.salesTrend}
            provinceRevenue={data.provinceRevenue}
            topProducts={data.topProducts}
          />
        </Suspense>

        <div className="dashboard-lower-grid">
          <Suspense
            fallback={
              <section
                className="dashboard-panel"
                data-testid="revenue-map-loading"
              >
                <p className="map-message">Loading revenue map…</p>
              </section>
            }
          >
            <ProvinceChoroplethMap cityRevenue={data.cityRevenue} />
          </Suspense>

          <section
            className="dashboard-panel low-stock-panel"
            data-testid="low-stock-table"
            aria-labelledby="low-stock-heading"
          >
            <header className="panel-heading">
              <div>
                <span className="dashboard-eyebrow">Inventory</span>
                <h2 id="low-stock-heading">Low stock</h2>
              </div>
              <span className="panel-count">
                {data.lowStock.length}{' '}
                {data.lowStock.length === 1 ? 'product' : 'products'}
              </span>
            </header>

            {data.lowStock.length === 0 ? (
              <p className="chart-empty" data-testid="low-stock-empty">
                All products are above their restock threshold.
              </p>
            ) : (
              <div className="table-scroll">
                <table className="low-stock-table">
                  <caption className="visually-hidden">
                    Products at or below their restock threshold
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Stock</th>
                      <th scope="col">Threshold</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lowStock.map((product) => (
                      <tr
                        key={product.id}
                        data-testid={`low-stock-${product.id}`}
                      >
                        <td className="low-stock-name">{product.name}</td>
                        <td
                          data-testid={`low-stock-current-${product.id}`}
                          className="low-stock-number"
                        >
                          {product.stock}
                        </td>
                        <td
                          data-testid={`low-stock-threshold-${product.id}`}
                          className="low-stock-number"
                        >
                          {product.restockThreshold}
                        </td>
                        <td>
                          <span
                            className={`stock-badge ${statusClass(product.stock)}`}
                          >
                            {getProductStatus(product)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="low-stock-hint">
              Restock items when stock reaches its threshold.
            </p>
          </section>
        </div>
      </div>
    </PersonnelShell>
  );
}
