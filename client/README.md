# Global SMS Platform - Frontend

This directory contains the Next.js App Router frontend for the Global SMS Management Platform.

## Package Manager

Use PNPM. Do not use npm, Yarn, or Bun for this project workspace.

```powershell
corepack pnpm install
corepack pnpm dev
```

The frontend runs at `http://localhost:3000` by default.

## Technology

- Next.js App Router
- TypeScript
- Tailwind CSS
- PNPM

## UI routes and design system

- **Public website:** `/` (landing with pricing preview and FAQ), `/features`, `/pricing` (clearly marked placeholder pricing), `/about`, `/contact` (UI-preview contact form that does not claim delivery).
- **Authentication (preserved designs):** `/login`, `/signup` connected to Better Auth and the Express API.
- **Role-specific dashboard previews:** `/user` (Overview, `/user/reports`, `/user/settings`), `/admin` (Overview, `/admin/sms`, `/admin/sms/send`, `/admin/contacts`, `/admin/contact-groups`, `/admin/sender-ids`, `/admin/reports`, `/admin/settings`), `/super-admin` (Overview, `/super-admin/users`, `/super-admin/admins`, `/super-admin/roles`, `/super-admin/accounts`, `/super-admin/reports`, `/super-admin/audit-logs`, `/super-admin/settings`).
- **Design system:** new dashboard and public-page UI is built with Tailwind CSS utilities and shadcn/ui-style components in `src/components/ui/` (`badge`, `table`, `dialog`, `progress`, `textarea`, plus existing `button`, `card`, `input`, `label`, `alert`, `checkbox`). No new custom stylesheet is used for these surfaces; the existing `globals.css` remains for the approved auth/landing pages. Charts are dependency-free Tailwind bar charts (Recharts was not installed).
- **Navigation and access:** role-specific sidebar navigation is defined in `src/lib/dashboard-navigation.ts` and filtered by the server-returned session permissions. The dashboard shell verifies the server session and exact role before rendering. Frontend visibility is UX only; backend authorization remains mandatory.
- **Demo data:** dashboard tables, cards, charts and preview actions use fixtures from `src/lib/demo-data.ts`, clearly labelled as sample design data. Mock actions (contact edits, role changes, SMS send preview, settings) update local page state only and do not claim MongoDB persistence, provider delivery or administrative changes. Login/registration continue to use the real Better Auth backend.

## Scripts

```powershell
corepack pnpm lint
corepack pnpm build
corepack pnpm start
```
