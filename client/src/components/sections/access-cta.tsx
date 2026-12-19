import Link from "next/link";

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
            Create a User account today, or sign in to the role-aware workspace.
            Admin and Super Admin dashboards are assigned through the platform
            role model, with backend authorization on every request.
          </p>
          <div className="access-panel__actions">
            <Link className="button button--light" href="/signup">
              Create an account
            </Link>
            <a className="access-panel__link" href="/login">
              Sign in to your workspace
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
