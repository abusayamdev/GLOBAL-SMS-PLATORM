import { SectionHeading } from "@/components/ui/section-heading";

const features = [
  {
    number: "A",
    title: "Destination-aware sending",
    description:
      "Keep country and carrier requirements in view. Availability is checked for the selected provider and route rather than assumed globally.",
    icon: (
      <>
        <circle cx="12" cy="12" r="8.25" />
        <path d="M3.9 9h16.2M3.9 15h16.2M12 3.75c2.1 2.25 3.15 5 3.15 8.25S14.1 18 12 20.25C9.9 18 8.85 15.25 8.85 12S9.9 6 12 3.75Z" />
      </>
    ),
  },
  {
    number: "B",
    title: "Sender identity controls",
    description:
      "Keep Sender ID status, destination, provider, and approval evidence connected—without treating one sender as valid everywhere.",
    icon: (
      <>
        <path d="M12 3.5 19 6v5.1c0 4.2-2.8 7.3-7 9.4-4.2-2.1-7-5.2-7-9.4V6l7-2.5Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  {
    number: "C",
    title: "Clear delivery states",
    description:
      "Separate a provider’s acceptance of a request from delivery information reported later, so each status says only what is known.",
    icon: (
      <>
        <path d="M4 17.5V12m5 5.5V7m5 10.5v-8m5 8V4.5" />
        <path d="M2.75 20h18.5" />
      </>
    ),
  },
];

export function FeatureGrid() {
  return (
    <section
      aria-labelledby="features-title"
      className="features-section section-pad"
      id="features"
    >
      <div className="container">
        <SectionHeading
          align="center"
          description="A focused set of controls for a more informed single-message workflow. Provider and country availability always needs verification."
          eyebrow="Built around control"
          id="features-title"
          title="Messaging tools with context built in."
        />

        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <div className="feature-card__top">
                <span aria-hidden="true" className="feature-card__icon">
                  <svg
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.6"
                    viewBox="0 0 24 24"
                  >
                    {feature.icon}
                  </svg>
                </span>
                <span className="feature-card__index">{feature.number}</span>
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
              <span aria-hidden="true" className="feature-card__rule" />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
