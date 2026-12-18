export function HeroSection() {
  return (
    <section aria-labelledby="hero-title" className="hero-section" id="home">
      <div className="container hero-section__grid">
        <div className="hero-section__copy">
          <p className="eyebrow">
            <span className="eyebrow__dot" />
            Business messaging, thoughtfully managed
          </p>
          <h1 id="hero-title">
            Send with clarity.
            <span>Reach beyond borders.</span>
          </h1>
          <p className="hero-section__description">
            A considered workspace for international SMS—bringing message
            preparation, sender rules, and delivery updates into one clear flow.
          </p>
          <div className="hero-section__actions">
            <a className="button button--primary button--large" href="#contact">
              Get started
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
            <a className="button button--outline button--large" href="#features">
              Explore the platform
            </a>
          </div>
          <p className="hero-section__note">
            Country and sender availability depends on provider and local
            requirements.
          </p>
        </div>

        <div
          aria-label="Illustrative preview of an SMS workflow. No message is sent."
          className="hero-preview"
          role="img"
        >
          <svg
            aria-hidden="true"
            className="hero-preview__routes"
            viewBox="0 0 560 480"
            fill="none"
          >
            <path d="M16 374C118 322 130 206 244 206s131 98 226 27 71-145 90-174" />
            <path d="M30 400c97-67 160-62 202-136s96-84 149-38 91 39 150-19" />
            <path d="M77 37c61 45 93 86 83 144s27 104 86 105 85-28 128-7 69 70 95 129" />
            <circle cx="244" cy="206" r="5" />
            <circle cx="470" cy="233" r="5" />
            <circle cx="317" cy="276" r="5" />
            <circle cx="469" cy="377" r="5" />
            <circle cx="160" cy="181" r="5" />
          </svg>

          <div className="hero-preview__topline">
            <span className="hero-preview__signal">
              <span />
              Message flow
            </span>
            <span className="hero-preview__preview-label">Concept preview</span>
          </div>

          <div className="message-card">
            <div className="message-card__heading">
              <div>
                <span className="message-card__overline">Single message</span>
                <h2>Prepare a send</h2>
              </div>
              <span aria-hidden="true" className="message-card__icon">
                <svg viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4.5 5.5h15v11h-8l-4.5 3v-3h-2.5v-11Z"
                    stroke="currentColor"
                    strokeLinejoin="round"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M8 9.5h8M8 12.5h5"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.6"
                  />
                </svg>
              </span>
            </div>

            <div className="message-card__field">
              <span>Destination</span>
              <strong>International recipient</strong>
            </div>
            <div className="message-card__field">
              <span>Sender identity</span>
              <strong>Review by destination</strong>
              <span aria-hidden="true" className="message-card__chevron">
                ⌄
              </span>
            </div>
            <div className="message-card__message">
              <span>Message</span>
              <p>
                Your team can prepare a message and review its destination
                requirements before sending.
              </p>
              <span className="message-card__message-meta">Illustrative copy</span>
            </div>
            <div className="message-card__footer">
              <span className="message-card__draft">
                <span />
                Preview only
              </span>
              <span className="message-card__button">Review details</span>
            </div>
          </div>

          <p className="hero-preview__caption">
            Illustrative interface. No SMS is sent.
          </p>
        </div>
      </div>
    </section>
  );
}
