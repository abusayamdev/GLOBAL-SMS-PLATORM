"use client";

import { useMemo, useState } from "react";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog, FormDialog } from "@/components/dashboard/dialogs";
import { DemoTag, PageHeader } from "@/components/dashboard/primitives";
import { demoContacts, demoContactGroups } from "@/lib/demo-data";

type ContactRow = (typeof demoContacts)[number];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GROUPS = demoContactGroups.map((group) => group.name);

export default function AdminContactsPage() {
  const [contacts, setContacts] = useState<ContactRow[]>(demoContacts);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const [viewing, setViewing] = useState<ContactRow | null>(null);
  const [deleting, setDeleting] = useState<ContactRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState({ name: "", email: "", phone: "", group: GROUPS[0] ?? "Customers" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    return contacts.filter((contact) => {
      const matchesSearch =
        !search.trim() ||
        `${contact.name} ${contact.email} ${contact.phone} ${contact.group}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      const matchesGroup = groupFilter === "all" || contact.group === groupFilter;
      return matchesSearch && matchesGroup;
    });
  }, [contacts, groupFilter, search]);

  const paged = paginate(filtered, page, 6);

  function openAdd() {
    setEditingId(null);
    setFormValues({ name: "", email: "", phone: "", group: GROUPS[0] ?? "Customers" });
    setFormErrors({});
    setFormOpen(true);
  }

  function openEdit(contact: ContactRow) {
    setEditingId(contact.id);
    setFormValues({
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      group: contact.group,
    });
    setFormErrors({});
    setFormOpen(true);
  }

  function submitForm() {
    const errors: Record<string, string> = {};
    if (!formValues.name.trim()) errors.name = "Enter a contact name.";
    if (!EMAIL_PATTERN.test(formValues.email.trim())) errors.email = "Enter a valid email address.";
    if (formValues.phone.replace(/[^\d]/g, "").length < 8) errors.phone = "Enter a valid phone number.";
    if (!formValues.group) errors.group = "Choose a group.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (editingId) {
      setContacts((current) =>
        current.map((contact) =>
          contact.id === editingId
            ? { ...contact, ...formValues, name: formValues.name.trim(), email: formValues.email.trim(), phone: formValues.phone.trim() }
            : contact
        )
      );
      setNotice("UI preview only — the contact edit exists only in this page's local demo state; nothing was saved to a database.");
    } else {
      const newContact: ContactRow = {
        id: `CNT-DEMO-${contacts.length + 1}`,
        name: formValues.name.trim(),
        email: formValues.email.trim(),
        phone: formValues.phone.trim(),
        group: formValues.group,
        createdAt: "2026-12-19",
      };
      setContacts((current) => [newContact, ...current]);
      setNotice("UI preview only — the new contact exists only in this page's local demo state; nothing was saved to a database.");
    }
    setFormOpen(false);
    setPage(1);
  }

  const columns: DataTableColumn<ContactRow>[] = [
    {
      key: "name",
      header: "Contact",
      render: (contact) => (
        <>
          <span className="font-semibold text-slate-800">{contact.name}</span>
          <span className="mt-0.5 block text-[10px] text-slate-400">{contact.email}</span>
        </>
      ),
    },
    { key: "phone", header: "Phone", render: (contact) => contact.phone },
    { key: "group", header: "Group", render: (contact) => <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-slate-600">{contact.group}</span> },
    { key: "created", header: "Created", render: (contact) => contact.createdAt },
    {
      key: "actions",
      header: "Actions",
      render: (contact) => (
        <div className="flex flex-wrap gap-1.5">
          <button className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50" onClick={() => setViewing(contact)} type="button">
            <Eye aria-hidden="true" className="mr-1 inline size-3" /> View
          </button>
          <button className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50" onClick={() => openEdit(contact)} type="button">
            <Pencil aria-hidden="true" className="mr-1 inline size-3" /> Edit
          </button>
          <button className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 text-red-600 hover:bg-red-50" onClick={() => setDeleting(contact)} type="button">
            <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Search, filter and manage contacts. These UI previews use local demo state only — no contact record is saved to MongoDB."
        eyebrow="Contacts"
        actions={
          <>
            <DemoTag />
            <button className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 bg-blue-600 text-white hover:bg-blue-700" onClick={openAdd} type="button">
              <Plus aria-hidden="true" /> Add contact
            </button>
          </>
        }
        title="Contacts"
      />

      {notice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="status">{notice}</div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs" aria-label="Contacts table">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search contacts"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search name, email, phone…"
            value={search}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter contacts by group"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              onChange={(event) => {
                setGroupFilter(event.target.value);
                setPage(1);
              }}
              value={groupFilter}
            >
              <option value="all">All groups</option>
              {GROUPS.map((group) => (
                <option key={group} value={group}>{group}</option>
              ))}
            </select>
          </div>
        </div>
        <DataTable
          caption="Sample contacts"
          columns={columns}
          emptyMessage="No contacts match the current search and group filter. Try clearing filters."
          emptyTitle="No contacts found"
          getRowId={(row) => row.id}
          rows={paged.rows}
        />
        <TablePagination
          itemLabel="contacts"
          onPageChange={setPage}
          page={paged.page}
          totalItems={paged.totalItems}
          totalPages={paged.totalPages}
        />
      </section>

      <FormDialog
        description="Edit contact details in the local design preview. No database write occurs."
        onCancel={() => setFormOpen(false)}
        onSubmit={submitForm}
        open={formOpen}
        submitLabel={editingId ? "Update preview contact" : "Add preview contact"}
        title={editingId ? "Edit contact" : "Add contact"}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <label htmlFor="contact-form-name">Name</label>
            <input
              aria-invalid={formErrors.name ? true : undefined}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="contact-form-name"
              onChange={(event) => setFormValues((current) => ({ ...current, name: event.target.value }))}
              type="text"
              value={formValues.name}
            />
            {formErrors.name && <p className="text-[11px] text-red-700">{formErrors.name}</p>}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="contact-form-email">Email</label>
            <input
              aria-invalid={formErrors.email ? true : undefined}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="contact-form-email"
              onChange={(event) => setFormValues((current) => ({ ...current, email: event.target.value }))}
              type="email"
              value={formValues.email}
            />
            {formErrors.email && <p className="text-[11px] text-red-700">{formErrors.email}</p>}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="contact-form-phone">Phone</label>
            <input
              aria-invalid={formErrors.phone ? true : undefined}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="contact-form-phone"
              onChange={(event) => setFormValues((current) => ({ ...current, phone: event.target.value }))}
              placeholder="+8801XXXXXXXXX"
              type="tel"
              value={formValues.phone}
            />
            {formErrors.phone && <p className="text-[11px] text-red-700">{formErrors.phone}</p>}
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <label htmlFor="contact-form-group">Group</label>
            <select
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="contact-form-group"
              onChange={(event) => setFormValues((current) => ({ ...current, group: event.target.value }))}
              value={formValues.group}
            >
              {GROUPS.map((group) => (
                <option key={group} value={group}>{group}</option>
              ))}
            </select>
          </div>
        </div>
      </FormDialog>

      <FormDialog
        cancelLabel="Close"
        onCancel={() => setViewing(null)}
        onSubmit={() => setViewing(null)}
        open={viewing !== null}
        submitLabel="Done"
        title={viewing?.name ?? "Contact details"}
      >
        {viewing && (
          <dl className="grid grid-cols-1 gap-3 text-[11px] sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Email</dt><dd className="font-medium text-navy">{viewing.email}</dd></div>
            <div><dt className="text-muted-foreground">Phone</dt><dd className="font-medium text-navy">{viewing.phone}</dd></div>
            <div><dt className="text-muted-foreground">Group</dt><dd className="font-medium text-navy">{viewing.group}</dd></div>
            <div><dt className="text-muted-foreground">Created</dt><dd className="font-medium text-navy">{viewing.createdAt}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">Contact ID (demo)</dt><dd className="font-medium text-navy">{viewing.id}</dd></div>
          </dl>
        )}
      </FormDialog>

      <ConfirmDialog
        confirmLabel="Delete preview contact"
        description={
          deleting
            ? `Remove “${deleting.name}” from this page's local demo state? This does not delete any database record.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            setContacts((current) => current.filter((contact) => contact.id !== deleting.id));
            setNotice("UI preview only — the contact was removed from local demo state only; no database record changed.");
          }
          setDeleting(null);
        }}
        open={deleting !== null}
        title="Delete contact preview?"
        tone="danger"
      />
    </>
  );
}
