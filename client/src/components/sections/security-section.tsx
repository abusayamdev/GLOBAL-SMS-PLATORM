import { SectionHeading } from "@/components/ui/section-heading";

const safeguards = [
  {
    title: "Admin-only by design",
    description:
      "The initial product is scoped for one authorized administrator, with no public registration.",
  },
  {
    title: "Secrets stay server-side",
    description:
      "Provider credentials belong in protected server environment settings, never in the browser.",
  },
  {
    title: "Evidence over assumptions",
    description:
      "Sender approval, country support, and delivery status are treated as facts to verify.",
  },
];

export function SecuritySection() {
  return (
    <section
      aria-labelledby="security-title"
      className="security-section section-pad"
      id="security"
    >
      <div className="container security-section__layout">
        <div className="security-section__intro">
          <SectionHeading
            description="International messaging needs careful handling. The product direction prioritizes controlled access, protected credentials, and honest status reporting."
            eyebrow="Trust is a process"
            id="security-title"
            title="Security and reliability start with good boundaries."
          />
          <p className="security-section__qualification">
            No certification, delivery guarantee, or regulatory approval is
            claimed.
          </p>
        </div>

        <div className="safeguard-list">
          {safeguards.map((safeguard, index) => (
            <article className="safeguard" key={safeguard.title}>
              <span className="safeguard__number">0{index + 1}</span>
              <div>
                <h3>{safeguard.title}</h3>
                <p>{safeguard.description}</p>
              </div>
              <span aria-hidden="true" className="safeguard__check">
                <svg viewBox="0 0 20 20" fill="none">
                  <path
                    d="m5 10 3.2 3.2L15.5 6"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
              </span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
