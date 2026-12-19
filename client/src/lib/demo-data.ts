// DESIGN-ONLY DEMO DATA (frontend design phase).
// None of these fixtures come from MongoDB, Better Auth, or any backend API.
// They exist solely to render dashboard layouts, tables, charts and dialog
// states. Do not use them for authentication or authorization decisions.

export const DEMO_NOTICE =
  "Design preview — all figures, rows and events below are sample UI data, not live platform records. Actions are not connected to the backend yet.";

export type DemoStatus =
  | "delivered"
  | "sent"
  | "pending"
  | "failed"
  | "active"
  | "inactive"
  | "approved"
  | "rejected";

export const demoNotifications = [
  {
    id: "n1",
    title: "Sample notification: report ready",
    body: "This is placeholder notification UI content.",
    time: "10 min ago",
  },
  {
    id: "n2",
    title: "Sample notification: sender review",
    body: "Placeholder status for the Sender ID review queue.",
    time: "2 hours ago",
  },
  {
    id: "n3",
    title: "Sample notification: security reminder",
    body: "Placeholder reminder to review your account settings.",
    time: "Yesterday",
  },
];

export const demoMessages = [
  { id: "MSG-1041", recipient: "+880 1XX-XXXX-101", senderId: "GLOBALSMS", message: "Order confirmation preview message.", status: "delivered" as DemoStatus, createdAt: "2026-12-19 09:42", deliveredAt: "2026-12-19 09:42" },
  { id: "MSG-1040", recipient: "+880 1XX-XXXX-102", senderId: "GLOBALSMS", message: "Delivery update preview message.", status: "delivered" as DemoStatus, createdAt: "2026-12-19 09:18", deliveredAt: "2026-12-19 09:19" },
  { id: "MSG-1039", recipient: "+44 7XXX-XXXX-203", senderId: "GLOBALSMS", message: "Appointment reminder sample.", status: "sent" as DemoStatus, createdAt: "2026-12-19 08:55", deliveredAt: "" },
  { id: "MSG-1038", recipient: "+1 415-XXX-XXXX", senderId: "GLOBALSMS", message: "Verification code sample message.", status: "failed" as DemoStatus, createdAt: "2026-12-19 08:31", deliveredAt: "" },
  { id: "MSG-1037", recipient: "+880 1XX-XXXX-104", senderId: "GLOBALSMS", message: "Payment received sample notice.", status: "delivered" as DemoStatus, createdAt: "2026-12-18 21:10", deliveredAt: "2026-12-18 21:10" },
  { id: "MSG-1036", recipient: "+91 98XXX-XXXX-05", senderId: "GLOBALSMS", message: "Account update sample message.", status: "pending" as DemoStatus, createdAt: "2026-12-18 20:44", deliveredAt: "" },
  { id: "MSG-1035", recipient: "+880 1XX-XXXX-105", senderId: "GLOBALSMS", message: "Campaign preview placeholder text.", status: "delivered" as DemoStatus, createdAt: "2026-12-18 18:22", deliveredAt: "2026-12-18 18:22" },
  { id: "MSG-1034", recipient: "+880 1XX-XXXX-106", senderId: "GLOBALSMS", message: "Service outage sample notification.", status: "failed" as DemoStatus, createdAt: "2026-12-18 16:05", deliveredAt: "" },
  { id: "MSG-1033", recipient: "+971 5X-XXX-XXXX", senderId: "GLOBALSMS", message: "Welcome message preview text.", status: "delivered" as DemoStatus, createdAt: "2026-12-18 14:31", deliveredAt: "2026-12-18 14:31" },
  { id: "MSG-1032", recipient: "+880 1XX-XXXX-107", senderId: "GLOBALSMS", message: "Invoice reminder sample message.", status: "sent" as DemoStatus, createdAt: "2026-12-18 11:02", deliveredAt: "" },
  { id: "MSG-1031", recipient: "+880 1XX-XXXX-108", senderId: "GLOBALSMS", message: "Feedback request sample text.", status: "delivered" as DemoStatus, createdAt: "2026-12-17 17:45", deliveredAt: "2026-12-17 17:45" },
  { id: "MSG-1030", recipient: "+880 1XX-XXXX-109", senderId: "GLOBALSMS", message: "Schedule change sample message.", status: "delivered" as DemoStatus, createdAt: "2026-12-17 15:20", deliveredAt: "2026-12-17 15:20" },
];

export const demoContacts = [
  { id: "CNT-001", name: "Demo Contact One", email: "contact1@example.test", phone: "+880 1XX-XXX-101", group: "Customers", createdAt: "2026-12-10" },
  { id: "CNT-002", name: "Demo Contact Two", email: "contact2@example.test", phone: "+880 1XX-XXX-102", group: "Customers", createdAt: "2026-12-10" },
  { id: "CNT-003", name: "Demo Contact Three", email: "contact3@example.test", phone: "+880 1XX-XXX-103", group: "Leads", createdAt: "2026-12-09" },
  { id: "CNT-004", name: "Demo Contact Four", email: "contact4@example.test", phone: "+1 415-XXX-0104", group: "Partners", createdAt: "2026-12-08" },
  { id: "CNT-005", name: "Demo Contact Five", email: "contact5@example.test", phone: "+44 7XXX-XXX-105", group: "Leads", createdAt: "2026-12-07" },
  { id: "CNT-006", name: "Demo Contact Six", email: "contact6@example.test", phone: "+91 98XXX-XXX-06", group: "Customers", createdAt: "2026-12-06" },
  { id: "CNT-007", name: "Demo Contact Seven", email: "contact7@example.test", phone: "+971 5X-XXX-0107", group: "Partners", createdAt: "2026-12-05" },
  { id: "CNT-008", name: "Demo Contact Eight", email: "contact8@example.test", phone: "+880 1XX-XXX-108", group: "Customers", createdAt: "2026-12-04" },
];

export const demoContactGroups = [
  { id: "GRP-01", name: "Customers", description: "Sample group for customer notifications.", members: 4, updatedAt: "2026-12-18" },
  { id: "GRP-02", name: "Leads", description: "Sample group for prospective contacts.", members: 2, updatedAt: "2026-12-17" },
  { id: "GRP-03", name: "Partners", description: "Sample group for business partners.", members: 2, updatedAt: "2026-12-15" },
  { id: "GRP-04", name: "Internal Alerts", description: "Sample group for operations notices.", members: 0, updatedAt: "2026-12-12" },
];

export const demoSenderIds = [
  { id: "SID-01", name: "GLOBALSMS", country: "Bangladesh", status: "approved" as DemoStatus, submittedAt: "2026-12-01", reviewNote: "Sample approval note." },
  { id: "SID-02", name: "GLOBALSMS", country: "United Kingdom", status: "approved" as DemoStatus, submittedAt: "2026-12-02", reviewNote: "Sample approval note." },
  { id: "SID-03", name: "GSMS-ALERT", country: "India", status: "pending" as DemoStatus, submittedAt: "2026-12-15", reviewNote: "Awaiting sample review." },
  { id: "SID-04", name: "GSMS-PROMO", country: "United Arab Emirates", status: "rejected" as DemoStatus, submittedAt: "2026-12-11", reviewNote: "Sample rejection reason for demonstration." },
];

export const demoReports = [
  { id: "RPT-01", title: "Monthly delivery summary", description: "Sample delivery performance overview for the selected period.", type: "Delivery", dateRange: "Dec 1 – Dec 19, 2026", updatedAt: "2026-12-19", status: "Ready" },
  { id: "RPT-02", title: "Message volume by day", description: "Sample daily submitted and delivered message counts.", type: "Usage", dateRange: "Dec 1 – Dec 19, 2026", updatedAt: "2026-12-19", status: "Ready" },
  { id: "RPT-03", title: "Sender ID activity", description: "Sample message counts grouped by Sender ID.", type: "Usage", dateRange: "Dec 1 – Dec 15, 2026", updatedAt: "2026-12-15", status: "Ready" },
  { id: "RPT-04", title: "Failed message review", description: "Sample list of failed statuses for operational review.", type: "Quality", dateRange: "Dec 10 – Dec 19, 2026", updatedAt: "2026-12-19", status: "Ready" },
  { id: "RPT-05", title: "Contact group reach", description: "Sample group-level delivery summary.", type: "Audience", dateRange: "Nov 20 – Dec 19, 2026", updatedAt: "2026-12-18", status: "Ready" },
];

export const demoUsers = [
  { id: "USR-1001", name: "Demo User One", email: "user1@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-18", lastActive: "Today" },
  { id: "USR-1002", name: "Demo User Two", email: "user2@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-17", lastActive: "Today" },
  { id: "USR-1003", name: "Demo User Three", email: "user3@example.test", role: "user", status: "inactive" as DemoStatus, joinedAt: "2026-12-16", lastActive: "2 days ago" },
  { id: "USR-1004", name: "Demo Admin One", email: "admin1@example.test", role: "admin", status: "active" as DemoStatus, joinedAt: "2026-12-12", lastActive: "Today" },
  { id: "USR-1005", name: "Demo User Four", email: "user4@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-12", lastActive: "Yesterday" },
  { id: "USR-1006", name: "Demo Admin Two", email: "admin2@example.test", role: "admin", status: "active" as DemoStatus, joinedAt: "2026-12-10", lastActive: "Today" },
  { id: "USR-1007", name: "Demo User Five", email: "user5@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-09", lastActive: "3 days ago" },
  { id: "USR-1008", name: "Demo User Six", email: "user6@example.test", role: "user", status: "inactive" as DemoStatus, joinedAt: "2026-12-08", lastActive: "1 week ago" },
  { id: "USR-1009", name: "Demo User Seven", email: "user7@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-07", lastActive: "Today" },
  { id: "USR-1010", name: "Demo Admin Three", email: "admin3@example.test", role: "admin", status: "inactive" as DemoStatus, joinedAt: "2026-12-05", lastActive: "5 days ago" },
  { id: "USR-1011", name: "Demo User Eight", email: "user8@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-04", lastActive: "Yesterday" },
  { id: "USR-1012", name: "Demo User Nine", email: "user9@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-03", lastActive: "2 days ago" },
  { id: "USR-1013", name: "Demo User Ten", email: "user10@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-02", lastActive: "Today" },
  { id: "USR-1014", name: "Demo User Eleven", email: "user11@example.test", role: "user", status: "active" as DemoStatus, joinedAt: "2026-12-01", lastActive: "4 days ago" },
];

export const demoAuditLogs = [
  { id: "AUD-2201", actor: "Demo Super Admin", actorRole: "super_admin", action: "Role change (sample)", target: "user2@example.test", timestamp: "2026-12-19 09:12", result: "Success" },
  { id: "AUD-2200", actor: "Demo Super Admin", actorRole: "super_admin", action: "Account deactivated (sample)", target: "user3@example.test", timestamp: "2026-12-19 08:40", result: "Success" },
  { id: "AUD-2199", actor: "Demo Admin One", actorRole: "admin", action: "Sender ID submission (sample)", target: "GSMS-ALERT", timestamp: "2026-12-18 17:25", result: "Pending" },
  { id: "AUD-2198", actor: "Demo Super Admin", actorRole: "super_admin", action: "Account activated (sample)", target: "user4@example.test", timestamp: "2026-12-18 15:03", result: "Success" },
  { id: "AUD-2197", actor: "Demo Admin Two", actorRole: "admin", action: "Contact updated (sample)", target: "CNT-002", timestamp: "2026-12-18 12:31", result: "Success" },
  { id: "AUD-2196", actor: "Demo Super Admin", actorRole: "super_admin", action: "Role change (sample)", target: "admin2@example.test", timestamp: "2026-12-17 16:44", result: "Success" },
  { id: "AUD-2195", actor: "Demo Admin One", actorRole: "admin", action: "SMS submitted (sample)", target: "MSG-1040", timestamp: "2026-12-17 09:18", result: "Success" },
  { id: "AUD-2194", actor: "Demo Super Admin", actorRole: "super_admin", action: "Settings reviewed (sample)", target: "Platform settings", timestamp: "2026-12-16 14:12", result: "Success" },
  { id: "AUD-2193", actor: "Demo Admin Two", actorRole: "admin", action: "Group created (sample)", target: "Internal Alerts", timestamp: "2026-12-15 11:09", result: "Success" },
  { id: "AUD-2192", actor: "Demo Super Admin", actorRole: "super_admin", action: "Report exported (sample)", target: "Monthly delivery summary", timestamp: "2026-12-14 10:05", result: "Success" },
  { id: "AUD-2191", actor: "Demo Admin One", actorRole: "admin", action: "SMS submitted (sample)", target: "MSG-1037", timestamp: "2026-12-13 18:22", result: "Success" },
  { id: "AUD-2190", actor: "Demo Super Admin", actorRole: "super_admin", action: "Account deactivated (sample)", target: "admin3@example.test", timestamp: "2026-12-12 09:40", result: "Success" },
];

export const demoActivitySeries = [
  { label: "Mon", sent: 62, delivered: 54 },
  { label: "Tue", sent: 78, delivered: 71 },
  { label: "Wed", sent: 54, delivered: 48 },
  { label: "Thu", sent: 90, delivered: 81 },
  { label: "Fri", sent: 83, delivered: 76 },
  { label: "Sat", sent: 41, delivered: 39 },
  { label: "Sun", sent: 67, delivered: 60 },
];

export const demoReportSeries = [
  { label: "Week 1", sent: 210, delivered: 191 },
  { label: "Week 2", sent: 248, delivered: 229 },
  { label: "Week 3", sent: 226, delivered: 204 },
  { label: "Week 4", sent: 268, delivered: 250 },
];

export const demoPlatformSeries = [
  { label: "Jul", sent: 410, delivered: 372 },
  { label: "Aug", sent: 468, delivered: 430 },
  { label: "Sep", sent: 520, delivered: 481 },
  { label: "Oct", sent: 488, delivered: 452 },
  { label: "Nov", sent: 562, delivered: 529 },
  { label: "Dec", sent: 594, delivered: 552 },
];

export function demoUserSummary(role: string) {
  return {
    total: demoUsers.length,
    active: demoUsers.filter((u) => u.status === "active").length,
    admins: demoUsers.filter((u) => u.role === "admin").length,
    users: demoUsers.filter((u) => u.role === "user").length,
    role,
  };
}
