import { SectionHeading } from "@/components/ui/section-heading";

const considerations = [
  "Sender registration",
  "Local carrier rules",
  "Message format",
];

export function GlobalReachSection() {
  return (
    <section
      aria-labelledby="solutions-title"
      className="global-section"
      id="solutions"
    >
      <div className="container">
        <div className="global-panel">
          <svg
            aria-hidden="true"
            className="global-panel__map"
            viewBox="0 0 720 520"
            fill="none"
          >
            <path d="M87 159 131 122l51 8 19 31 43 7 10 31-23 23 8 26-44 24-23 51-34-4-17-44-31-19-12-47-31-16 8-34Z" />
            <path d="m303 132 48-23 48 10 18 27-16 25-42 6-14 32-32-14-26-31 16-32Z" />
            <path d="m372 228 42-19 57 13 43 39-12 44-37 18-9 49-41 14-30-35-29-8-22-52 18-33-10-30Z" />
            <path d="m475 129 61-19 59 20 24 33-27 21-48-8-34 25-29-23-26-49Z" />
            <path d="m534 278 46-9 36 27-5 34-37 21-41-22 1-51Z" />
            <path d="M130 213c122 89 179 110 267 37s132-71 217-39" />
            <path d="M156 330c136-38 207-39 278-101s102-92 181-69" />
            <circle cx="131" cy="213" r="5" />
            <circle cx="397" cy="250" r="5" />
            <circle cx="614" cy="210" r="5" />
            <circle cx="434" cy="355" r="5" />
          </svg>

          <div className="global-panel__copy">
            <SectionHeading
              description="Telecom rules vary by country, provider, and carrier. The platform is designed to make those differences part of the workflow—not an afterthought."
              eyebrow="Global intent, local rules"
              id="solutions-title"
              title="Reach starts with knowing the route."
            />
            <p className="global-panel__disclaimer">
              No universal country coverage or Sender ID approval is assumed.
            </p>
          </div>

          <div aria-label="Destination checks to review" className="global-checks">
            {considerations.map((item, index) => (
              <div className="global-check" key={item}>
                <span className="global-check__number">0{index + 1}</span>
                <span>{item}</span>
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                  <path
                    d="m5 10 3.2 3.2L15.5 6"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
