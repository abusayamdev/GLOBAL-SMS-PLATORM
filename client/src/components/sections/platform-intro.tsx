import { SectionHeading } from "@/components/ui/section-heading";

const principles = [
  {
    number: "01",
    title: "Prepare",
    description:
      "Keep the recipient, message, and intended destination together from the start.",
  },
  {
    number: "02",
    title: "Review",
    description:
      "Check country-specific sender requirements before choosing an eligible route.",
  },
  {
    number: "03",
    title: "Understand",
    description:
      "Distinguish provider acceptance from a later delivery status update.",
  },
];

export function PlatformIntro() {
  return (
    <section aria-labelledby="about-title" className="intro-section" id="about">
      <div className="container">
        <div className="intro-section__top">
          <SectionHeading
            description="International SMS involves more than a send button. This platform is being shaped around the context an administrator needs before and after each message."
            eyebrow="A clearer way to work"
            id="about-title"
            title="One sending flow. The details that matter."
          />
          <p className="intro-section__aside">
            Designed for an authorized administrator, with controls that make
            destination rules and message outcomes easier to understand.
          </p>
        </div>

        <div className="principle-list">
          {principles.map((principle) => (
            <article className="principle" key={principle.number}>
              <span className="principle__number">{principle.number}</span>
              <div>
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </div>
              <span aria-hidden="true" className="principle__arrow">
                ↗
              </span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
