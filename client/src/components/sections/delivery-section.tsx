import { SectionHeading } from "@/components/ui/section-heading";

const events = [
  {
    label: "01",
    title: "Submission request",
    detail: "The platform records that a send was requested.",
    tone: "blue",
  },
  {
    label: "02",
    title: "Provider response",
    detail: "Acceptance means queued or accepted—not delivered.",
    tone: "navy",
  },
  {
    label: "03",
    title: "Delivery update",
    detail: "A later callback reports the provider’s available status.",
    tone: "mint",
  },
];

export function DeliverySection() {
  return (
    <section
      aria-labelledby="documentation-title"
      className="delivery-section section-pad"
      id="documentation"
    >
      <div className="container delivery-section__layout">
        <SectionHeading
          description="Clear records help an administrator understand what happened at each step, without turning a provider acknowledgement into a delivery promise."
          eyebrow="Understand each update"
          id="documentation-title"
          title="A send request is only the beginning."
        />

        <div className="delivery-flow">
          <span aria-hidden="true" className="delivery-flow__line" />
          {events.map((event) => (
            <article
              className={`delivery-event delivery-event--${event.tone}`}
              key={event.label}
            >
              <span className="delivery-event__marker">{event.label}</span>
              <div>
                <h3>{event.title}</h3>
                <p>{event.detail}</p>
              </div>
              <span className="delivery-event__arrow" aria-hidden="true">
                ↗
              </span>
            </article>
          ))}
          <p className="delivery-flow__note">
            Delivery information depends on the provider and destination
            network.
          </p>
        </div>
      </div>
    </section>
  );
}
