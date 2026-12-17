import { Link } from 'react-router-dom';
import '../../styles/capstone/index.css';
import '../../styles/capstone/responsive.css';
import './landing.css';

const PRODUCT_IMAGES = [
  { src: '/assets/images/Product1.png', alt: 'Pool Chemical Product' },
  { src: '/assets/images/Product3.png', alt: 'Pool Supply Product' },
  { src: '/assets/images/Product3.png', alt: 'Pool Maintenance Product' },
  { src: '/assets/images/Product2.png', alt: 'Pool Equipment' },
] as const;

/**
 * Guest landing reproducing CAPSTONE's index.php: fixed DKAT navbar with
 * Staff Login, hero heading, supporting copy, View Website call to action,
 * and the 2x2 product image grid. Both buttons lead to the demo login.
 */
export default function LandingPage() {
  return (
    <div className="landing-page">
      <nav className="navbar fixed-top" aria-label="DKAT Store">
        <div className="container d-flex align-items-center justify-content-between gap-3">
          <Link className="navbar-brand" to="/">
            DKAT Store<span>.</span>
          </Link>
          <ul className="navbar-nav ms-auto align-items-center">
            <li className="nav-item">
              <Link className="btn btn-nav" to="/login" data-testid="staff-login">
                Staff Login
              </Link>
            </li>
          </ul>
        </div>
      </nav>

      <section className="hero-section">
        <div className="container">
          <div className="row align-items-center">
            <div className="col-lg-6 mb-5 mb-lg-0">
              <h1 className="hero-title">
                DKAT <span>Chlorine and Swimming Pool Supply Trading</span>
              </h1>
              <p className="hero-text">
                We're here to help with your swimming pool. We supply Pool
                chemicals and other Pool Products.
              </p>
              <Link to="/login" className="btn-get-started" data-testid="landing-cta">
                View Website
                <i className="bi bi-arrow-right ms-2" aria-hidden="true" />
              </Link>
            </div>

            <div className="col-lg-6">
              <div className="services-grid" data-testid="landing-product-grid">
                <div className="row g-4">
                  {PRODUCT_IMAGES.map((image, index) => (
                    <div className="col-6" key={`${image.src}-${index}`}>
                      <div className="image-card">
                        <img
                          src={image.src}
                          alt={image.alt}
                          className="img-fluid rounded hover-zoom"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
