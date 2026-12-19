import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { PersonnelShell } from '../../components/personnel/PersonnelShell';
import {
  PRODUCT_IMAGE_PRESETS,
  createProduct,
  deleteProduct,
  getProductStatus,
  getProducts,
  updateProduct,
} from '../../data/products';
import { formatPeso } from '../../data/shop';
import type {
  Product,
  ProductInput,
  ProductStatus,
  ProductValidationErrors,
} from '../../types/entities';
import './products.css';

type StatusFilter = 'all' | 'in-stock' | 'low-stock' | 'out-of-stock';

const STATUS_FILTERS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'in-stock', label: 'In stock' },
  { value: 'low-stock', label: 'Low stock' },
  { value: 'out-of-stock', label: 'Out of stock' },
];

const FILTER_STATUS: Record<Exclude<StatusFilter, 'all'>, ProductStatus> = {
  'in-stock': 'In stock',
  'low-stock': 'Low stock',
  'out-of-stock': 'Out of stock',
};

const PRODUCT_SAVE_ERROR =
  'The product could not be saved in this browser. Your changes were not stored.';
const PRODUCT_DELETE_ERROR =
  'The product could not be deleted from this browser. The catalog was not changed.';
const PRODUCT_MISSING_ERROR =
  'The product could not be found. It may have been removed in another tab.';

function statusClass(status: ProductStatus): string {
  if (status === 'Out of stock') return 'status-out';
  if (status === 'Low stock') return 'status-low';
  return 'status-in';
}

function parseNumberInput(value: string): number {
  const trimmed = value.trim();
  if (trimmed === '') return Number.NaN;
  return Number(trimmed);
}

interface ProductFormState {
  name: string;
  description: string;
  price: string;
  stock: string;
  restockThreshold: string;
  image: string;
}

interface ProductFormDialogProps {
  product: Product | null;
  onClose: () => void;
  onSaved: (products: Product[]) => void;
  onError: (message: string) => void;
}

function ProductFormDialog({
  product,
  onClose,
  onSaved,
  onError,
}: ProductFormDialogProps) {
  const [form, setForm] = useState<ProductFormState>(() => ({
    name: product?.name ?? '',
    description: product?.description ?? '',
    price: product ? String(product.price) : '',
    stock: product ? String(product.stock) : '',
    restockThreshold: product ? String(product.restockThreshold) : '',
    image: product?.image ?? '',
  }));
  const [errors, setErrors] = useState<ProductValidationErrors>({});

  const updateField = <K extends keyof ProductFormState>(
    field: K,
    value: ProductFormState[K],
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input: ProductInput = {
      name: form.name,
      description: form.description,
      price: parseNumberInput(form.price),
      stock: parseNumberInput(form.stock),
      restockThreshold: parseNumberInput(form.restockThreshold),
      image: form.image,
    };
    const result = product
      ? updateProduct(product.id, input)
      : createProduct(input);

    if (result.ok) {
      onSaved(result.products);
      return;
    }
    if (result.reason === 'validation') {
      setErrors(result.errors);
      return;
    }
    if (result.reason === 'not-found') {
      onError(PRODUCT_MISSING_ERROR);
      return;
    }
    onError(PRODUCT_SAVE_ERROR);
  };

  return (
    <Modal
      title={product ? 'Edit product' : 'Add product'}
      onClose={onClose}
      size="lg"
    >
      <form
        className="product-form"
        data-testid="product-form"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="product-form-field">
          <label className="form-label" htmlFor="product-name">
            Name
          </label>
          <input
            id="product-name"
            className={`form-control${errors.name ? ' is-invalid' : ''}`}
            type="text"
            value={form.name}
            onChange={(event) => updateField('name', event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'product-error-name' : undefined}
            data-testid="product-name"
          />
          {errors.name ? (
            <p
              className="field-error"
              id="product-error-name"
              role="alert"
              data-testid="product-error-name"
            >
              {errors.name}
            </p>
          ) : null}
        </div>

        <div className="product-form-field">
          <label className="form-label" htmlFor="product-description">
            Description
          </label>
          <textarea
            id="product-description"
            className="form-control"
            rows={2}
            value={form.description}
            onChange={(event) =>
              updateField('description', event.target.value)
            }
            data-testid="product-description"
          />
        </div>

        <div className="product-form-row">
          <div className="product-form-field">
            <label className="form-label" htmlFor="product-price">
              Price (₱)
            </label>
            <input
              id="product-price"
              className={`form-control${errors.price ? ' is-invalid' : ''}`}
              type="number"
              min={0}
              step="any"
              value={form.price}
              onChange={(event) => updateField('price', event.target.value)}
              aria-invalid={errors.price ? true : undefined}
              aria-describedby={errors.price ? 'product-error-price' : undefined}
              data-testid="product-price"
            />
            {errors.price ? (
              <p
                className="field-error"
                id="product-error-price"
                role="alert"
                data-testid="product-error-price"
              >
                {errors.price}
              </p>
            ) : null}
          </div>

          <div className="product-form-field">
            <label className="form-label" htmlFor="product-stock">
              Stock
            </label>
            <input
              id="product-stock"
              className={`form-control${errors.stock ? ' is-invalid' : ''}`}
              type="number"
              min={0}
              step={1}
              value={form.stock}
              onChange={(event) => updateField('stock', event.target.value)}
              aria-invalid={errors.stock ? true : undefined}
              aria-describedby={errors.stock ? 'product-error-stock' : undefined}
              data-testid="product-stock"
            />
            {errors.stock ? (
              <p
                className="field-error"
                id="product-error-stock"
                role="alert"
                data-testid="product-error-stock"
              >
                {errors.stock}
              </p>
            ) : null}
          </div>

          <div className="product-form-field">
            <label className="form-label" htmlFor="product-threshold">
              Restock threshold
            </label>
            <input
              id="product-threshold"
              className={`form-control${errors.restockThreshold ? ' is-invalid' : ''}`}
              type="number"
              min={0}
              step={1}
              value={form.restockThreshold}
              onChange={(event) =>
                updateField('restockThreshold', event.target.value)
              }
              aria-invalid={errors.restockThreshold ? true : undefined}
              aria-describedby={
                errors.restockThreshold
                  ? 'product-error-threshold'
                  : undefined
              }
              data-testid="product-threshold"
            />
            {errors.restockThreshold ? (
              <p
                className="field-error"
                id="product-error-threshold"
                role="alert"
                data-testid="product-error-threshold"
              >
                {errors.restockThreshold}
              </p>
            ) : null}
          </div>
        </div>

        <fieldset
          className="product-form-fieldset"
          aria-describedby={errors.image ? 'product-error-image' : undefined}
        >
          <legend className="form-label">Product image</legend>
          <div className="product-image-grid">
            {PRODUCT_IMAGE_PRESETS.map((preset) => {
              const optionId = `product-image-option-${preset.slug}`;
              const checked = form.image === preset.path;
              return (
                <label
                  key={preset.slug}
                  htmlFor={optionId}
                  className={`product-image-option${checked ? ' is-selected' : ''}`}
                >
                  <input
                    id={optionId}
                    className="product-image-radio"
                    type="radio"
                    name="product-image"
                    value={preset.path}
                    checked={checked}
                    onChange={() => updateField('image', preset.path)}
                    data-testid={`product-image-${preset.slug}`}
                  />
                  <img
                    className="product-image-option-thumb"
                    src={preset.path}
                    alt=""
                  />
                  <span className="product-image-option-label">
                    {preset.label}
                  </span>
                </label>
              );
            })}
          </div>
          {errors.image ? (
            <p
              className="field-error"
              id="product-error-image"
              role="alert"
              data-testid="product-error-image"
            >
              {errors.image}
            </p>
          ) : null}
        </fieldset>

        <div className="product-form-actions">
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={onClose}
            data-testid="cancel-product"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-personnel-primary"
            data-testid="save-product"
          >
            {product ? 'Save Changes' : 'Save Product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Personnel product and inventory workspace: search, stock-status filter,
 * validated create/edit dialog with the 12 bundled image presets, confirmed
 * delete that prunes carts while keeping order snapshots, and status badges
 * that mirror the customer shop stock rules.
 */
export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [editor, setEditor] = useState<{ product: Product | null } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => {
      if (term && !product.name.toLowerCase().includes(term)) return false;
      if (statusFilter !== 'all') {
        return getProductStatus(product) === FILTER_STATUS[statusFilter];
      }
      return true;
    });
  }, [products, search, statusFilter]);

  useEffect(() => {
    // Keep the catalog fresh if products changed in another tab before navigation.
    setProducts(getProducts());
  }, []);

  const handleConfirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    const result = deleteProduct(target.id);
    if (result.ok) {
      setProducts(result.products);
      setDeleting(null);
      setError(null);
      if (editor?.product?.id === target.id) setEditor(null);
      return;
    }
    setDeleting(null);
    setError(
      result.reason === 'not-found' ? PRODUCT_MISSING_ERROR : PRODUCT_DELETE_ERROR,
    );
    setProducts(getProducts());
  };

  return (
    <PersonnelShell>
      <div className="dashboard-content products-content" data-testid="products-page">
        <header className="products-intro">
          <div>
            <span className="products-eyebrow">Personnel workspace</span>
            <h2>Products &amp; inventory</h2>
            <p>
              Manage the DKAT Store catalog, stock levels, restock thresholds, and
              bundled product images. Changes appear in the customer shop right
              away.
            </p>
          </div>
        </header>

        {error ? (
          <div
            className="alert alert-danger products-error"
            role="alert"
            data-testid="products-error"
          >
            {error}
          </div>
        ) : null}

        <div className="products-toolbar">
          <div className="products-filter-field products-search-field">
            <label htmlFor="products-search">Search products</label>
            <div className="products-input-wrap">
              <i className="bi bi-search" aria-hidden="true" />
              <input
                id="products-search"
                className="form-control"
                type="search"
                placeholder="Search by product name"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                data-testid="products-search"
              />
            </div>
          </div>

          <div className="products-filter-field">
            <label htmlFor="products-status-filter">Stock status</label>
            <select
              id="products-status-filter"
              className="form-select"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as StatusFilter)
              }
              data-testid="products-status-filter"
            >
              {STATUS_FILTERS.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="btn btn-personnel-primary products-add-button"
            onClick={() => setEditor({ product: null })}
            data-testid="add-product"
          >
            <i className="bi bi-plus-lg" aria-hidden="true" /> Add Product
          </button>
        </div>

        <section
          className="products-panel"
          data-testid="products-list"
          aria-labelledby="products-list-heading"
        >
          <header className="products-panel-heading">
            <div>
              <span className="products-eyebrow">Catalog</span>
              <h2 id="products-list-heading">Store products</h2>
            </div>
            <span className="products-count">
              {filtered.length} of {products.length}{' '}
              {products.length === 1 ? 'product' : 'products'}
            </span>
          </header>

          {filtered.length === 0 ? (
            <p className="products-empty" data-testid="products-empty">
              No products match your search or filter.
            </p>
          ) : (
            <div className="table-scroll">
              <table className="products-table">
                <caption className="visually-hidden">
                  Products with price, stock, restock threshold, stock status,
                  and actions
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Price</th>
                    <th scope="col">Stock</th>
                    <th scope="col">Threshold</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((product) => {
                    const productStatus = getProductStatus(product);
                    return (
                      <tr
                        key={product.id}
                        data-testid={`product-row-${product.id}`}
                      >
                        <td>
                          <div className="product-cell-main">
                            <img
                              className="product-row-image"
                              src={product.image}
                              alt={product.name}
                              data-testid={`product-image-${product.id}`}
                            />
                            <div className="product-row-text">
                              <span className="product-row-name">
                                {product.name}
                              </span>
                              <span className="product-row-description">
                                {product.description || 'No description.'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td
                          className="product-cell-numeric"
                          data-testid={`product-price-${product.id}`}
                        >
                          {formatPeso(product.price)}
                        </td>
                        <td
                          className="product-cell-numeric"
                          data-testid={`product-stock-${product.id}`}
                        >
                          {product.stock}
                        </td>
                        <td
                          className="product-cell-numeric"
                          data-testid={`product-threshold-${product.id}`}
                        >
                          {product.restockThreshold}
                        </td>
                        <td>
                          <span
                            className={`stock-badge ${statusClass(productStatus)}`}
                            data-testid={`product-status-${product.id}`}
                          >
                            {productStatus}
                          </span>
                        </td>
                        <td>
                          <div className="product-row-actions">
                            <button
                              type="button"
                              className="btn-product-action"
                              onClick={() => setEditor({ product })}
                              data-testid={`product-edit-${product.id}`}
                              aria-label={`Edit ${product.name}`}
                            >
                              <i className="bi bi-pencil-square" aria-hidden="true" />{' '}
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-product-action btn-product-delete"
                              onClick={() => setDeleting(product)}
                              data-testid={`product-delete-${product.id}`}
                              aria-label={`Delete ${product.name}`}
                            >
                              <i className="bi bi-trash" aria-hidden="true" />{' '}
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {editor ? (
          <ProductFormDialog
            key={editor.product?.id ?? 'new-product'}
            product={editor.product}
            onClose={() => setEditor(null)}
            onSaved={(nextProducts) => {
              setProducts(nextProducts);
              setEditor(null);
              setError(null);
            }}
            onError={(message) => {
              setError(message);
              setProducts(getProducts());
            }}
          />
        ) : null}

        {deleting ? (
          <Modal
            title="Delete product?"
            onClose={() => setDeleting(null)}
            size="sm"
            footer={
              <>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setDeleting(null)}
                  data-testid="cancel-delete-product"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleConfirmDelete}
                  data-testid="confirm-delete-product"
                >
                  Delete Product
                </button>
              </>
            }
          >
            <p className="product-delete-copy">
              Delete <strong>{deleting.name}</strong>? It will be removed from
              the customer shop and taken out of any carts that contain it.
              Existing order snapshots remain unchanged.
            </p>
          </Modal>
        ) : null}
      </div>
    </PersonnelShell>
  );
}
