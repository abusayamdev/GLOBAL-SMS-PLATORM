export function AccessCta() {
  return (
    <section aria-labelledby="contact-title" className="access-section" id="contact">
      <div className="container">
        <div className="access-panel">
          <div className="access-panel__orb" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <p className="eyebrow eyebrow--light">
            <span className="eyebrow__dot" />
            A focused first release
          </p>
          <h2 id="contact-title">Start with one clear, controlled send.</h2>
          <p className="access-panel__description">
            The initial release is being designed for a single authorized
            administrator. Public registration is not available.
          </p>
          <div className="access-panel__actions">
            <button
              className="button button--light"
              disabled
              title="Administrator access will be available after the authentication phase."
              type="button"
            >
              Admin access coming later
            </button>
            <a className="access-panel__link" href="#home">
              Return to overview
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                <path
                  d="M4.5 10h11m-4.5-4.5L15.5 10 11 14.5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.7"
                />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
