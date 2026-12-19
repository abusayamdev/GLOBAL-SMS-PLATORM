// Public marketing content. Pricing figures are placeholders only and are not
// approved commercial offers (see Pricing page notice).

export const publicPlans = [
  {
    name: "Starter",
    label: "Placeholder plan",
    price: "Pricing not published",
    priceNote: "Placeholder — final commercial pricing has not been approved.",
    description:
      "Illustrative entry-level plan for teams exploring single-message SMS workflows.",
    features: [
      "Dashboard and report viewing",
      "Single SMS workflows (planned)",
      "Contact and group organization (planned)",
      "Email support (planned)",
    ],
    cta: "Get started",
    href: "/signup",
    featured: false,
  },
  {
    name: "Growth",
    label: "Placeholder plan — illustrative",
    price: "Pricing not published",
    priceNote: "Placeholder — no price is being offered or confirmed.",
    description:
      "Illustrative plan for growing teams that need operational visibility and reporting.",
    features: [
      "Everything in Starter (planned)",
      "Operational SMS management (planned)",
      "Delivery and usage reports (planned)",
      "Sender ID workflow (planned)",
    ],
    cta: "Get started",
    href: "/signup",
    featured: true,
  },
  {
    name: "Enterprise",
    label: "Placeholder plan",
    price: "Contact us",
    priceNote: "Placeholder — commercial terms require a sales discussion.",
    description:
      "Illustrative plan for organizations with multi-team operational requirements.",
    features: [
      "Everything in Growth (planned)",
      "Priority operational support (planned)",
      "Commercial terms discussion",
      "Onboarding planning (planned)",
    ],
    cta: "Contact us",
    href: "/contact",
    featured: false,
  },
] as const;

export const publicFaqs = [
  {
    question: "Is the platform ready for live SMS sending?",
    answer:
      "Not yet. The current build is completing the frontend design and authentication foundation. SMS provider integration, sending, delivery webhooks, contacts, Sender IDs and reporting are scheduled for later, explicitly approved phases. No message is sent from this website or the demo dashboards.",
  },
  {
    question: "Who can create an account?",
    answer:
      "Public self-registration is enabled for the User role. Every new account receives the default user role on the server. Admin accounts are assigned by a Super Admin, and Super Admin access is limited to the secure offline bootstrap process.",
  },
  {
    question: "Why do the dashboards show sample data?",
    answer:
      "This release is a design-first frontend phase. Dashboard previews use clearly labelled sample fixtures so layouts, tables, dialogs and states can be reviewed before backend feature work begins. Sample data is never read from MongoDB or used for authentication.",
  },
  {
    question: "How are roles and permissions enforced?",
    answer:
      "The backend verifies the authenticated session, active account status, server-side role and required permission on every protected API request. Navigation visibility in the frontend is only a user-experience aid and is never treated as authorization.",
  },
  {
    question: "Is pricing final?",
    answer:
      "No. The pricing page uses clearly marked placeholder plans. No commercial price, billing policy or subscription terms have been approved yet.",
  },
  {
    question: "Does the contact form send a message?",
    answer:
      "No. The contact form is a UI preview with validation states. It does not deliver messages because no contact backend or email provider has been configured.",
  },
];

export const publicFeatures = [
  {
    title: "SMS management",
    description:
      "Prepare and track single-message workflows from a focused operational workspace as sending capabilities are delivered in upcoming phases.",
  },
  {
    title: "Message delivery monitoring",
    description:
      "Follow provider acceptance and delivery status separately with clear status badges, filters and history views designed for operational review.",
  },
  {
    title: "Contact management",
    description:
      "Organize recipient details in one place with searchable contact tables, detail views and clear validation states.",
  },
  {
    title: "Contact groups",
    description:
      "Group contacts for repeatable workflows and manage membership with straightforward, permission-aware interfaces.",
  },
  {
    title: "Sender ID management",
    description:
      "Submit Sender ID requests, review approval or rejection status and keep approved identifiers organized by destination.",
  },
  {
    title: "Reporting and analytics",
    description:
      "Explore delivery summaries, usage trends and date-filtered reports through clean tables and charts designed for decision-making.",
  },
  {
    title: "Role-aware access",
    description:
      "User, Admin and Super Admin experiences each receive their own navigation and permissions, with all authorization enforced on the backend.",
  },
  {
    title: "Platform security",
    description:
      "Database-backed sessions, secure cookies, server-side permission checks and audit logging are built into the platform foundation.",
  },
  {
    title: "Audit visibility",
    description:
      "Super Admin workspaces surface administrative activity tables with actor, action, target and timestamp context for review.",
  },
] as const;
