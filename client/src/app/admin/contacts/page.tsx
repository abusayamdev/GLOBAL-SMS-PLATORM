"use client";

// Live Admin Contacts page. Lists owner-scoped contacts + groups from MongoDB,
// supports search/group filter/pagination, create/edit/delete, details dialog,
// loading/error/refresh states, and prevents duplicate emails/phones per owner
// on the server. Dialogs are split into components under components/contacts/.

import { useEffect, useMemo, useState } from "react";
import {
  Eye,
  FolderOpen,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  Users,
  UsersRound,
} from "lucide-react";
import {
  DataTable,
  TablePagination,
  TableSearch,
  paginate,
  type DataTableColumn,
} from "@/components/dashboard/data-table";
import { ConfirmDialog } from "@/components/dashboard/dialogs";
import {
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
} from "@/components/dashboard/primitives";
import { ContactDetailsDialog } from "@/components/contacts/contact-details-dialog";
import {
  ContactFormDialog,
  type ContactFormPayload,
} from "@/components/contacts/contact-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  createContact,
  deleteContact,
  fetchContactGroups,
  fetchContacts,
  formatContactDate,
  updateContact,
  type ContactGroupRecord,
  type ContactRecord,
  type ContactSummary,
} from "@/lib/contacts-api";

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

export default function AdminContactsPage() {
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [summary, setSummary] = useState<ContactSummary>({
    total: 0,
    assigned: 0,
    unassigned: 0,
  });
  const [groups, setGroups] = useState<ContactGroupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [viewing, setViewing] = useState<ContactRecord | null>(null);
  const [deleting, setDeleting] = useState<ContactRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContactRecord | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchContacts(controller.signal),
      fetchContactGroups(controller.signal),
    ])
      .then(([contactsData, groupsData]) => {
        if (controller.signal.aborted) return;
        setContacts(contactsData.contacts);
        setSummary(contactsData.summary);
        setGroups(groupsData.groups);
        setLoadError("");
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setLoadError(
          errorMessage(caught, "Contacts could not be loaded from MongoDB.")
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function refreshAll(showSpinner = false) {
    if (showSpinner) setReloading(true);
    try {
      const [contactsData, groupsData] = await Promise.all([
        fetchContacts(),
        fetchContactGroups(),
      ]);
      setContacts(contactsData.contacts);
      setSummary(contactsData.summary);
      setGroups(groupsData.groups);
      setLoadError("");
    } catch (caught) {
      setLoadError(
        errorMessage(caught, "Contacts could not be loaded from MongoDB.")
      );
    } finally {
      if (showSpinner) setReloading(false);
    }
  }

  const filtered = useMemo(() => {
    return contacts.filter((contact) => {
      const haystack = `${contact.name} ${contact.email} ${contact.phone} ${contact.groupName ?? ""}`.toLowerCase();
      const matchesSearch =
        !search.trim() || haystack.includes(search.trim().toLowerCase());
      const matchesGroup =
        groupFilter === "all" ||
        (groupFilter === "unassigned"
          ? contact.groupId === null
          : contact.groupId === groupFilter);
      return matchesSearch && matchesGroup;
    });
  }, [contacts, groupFilter, search]);

  const paged = paginate(filtered, page, 8);

  function openAdd() {
    setEditing(null);
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(contact: ContactRecord) {
    setEditing(contact);
    setFormError("");
    setFormOpen(true);
  }

  async function handleSubmitContact(payload: ContactFormPayload) {
    setFormBusy(true);
    setFormError("");
    setNotice("");
    setActionError("");
    try {
      if (editing) {
        await updateContact(editing.id, payload);
        setNotice(`${payload.name} was updated.`);
      } else {
        await createContact(payload);
        setNotice(`${payload.name} was added to your contacts.`);
      }
      setFormOpen(false);
      setEditing(null);
      await refreshAll();
      setPage(1);
    } catch (caught) {
      setFormError(errorMessage(caught, "Unable to save the contact."));
    } finally {
      setFormBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    setActionBusy(true);
    setActionError("");
    setNotice("");
    try {
      await deleteContact(target.id);
      setNotice(`${target.name} was deleted.`);
      await refreshAll();
    } catch (caught) {
      setActionError(errorMessage(caught, "Unable to delete the contact."));
    } finally {
      setActionBusy(false);
    }
  }

  const columns: DataTableColumn<ContactRecord>[] = [
    {
      key: "name",
      header: "Contact",
      render: (contact) => (
        <>
          <span className="font-semibold text-slate-800">{contact.name}</span>
          <span className="mt-0.5 block text-[10px] break-all text-slate-500">
            {contact.email}
          </span>
        </>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (contact) => contact.phone,
    },
    {
      key: "group",
      header: "Group",
      render: (contact) =>
        contact.groupName ? (
          <Badge variant="info">{contact.groupName}</Badge>
        ) : (
          <Badge variant="outline">Unassigned</Badge>
        ),
    },
    {
      key: "created",
      header: "Created",
      render: (contact) => formatContactDate(contact.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      render: (contact) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
            onClick={() => setViewing(contact)}
            type="button"
          >
            <Eye aria-hidden="true" className="mr-1 inline size-3" /> View
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-50"
            disabled={actionBusy}
            onClick={() => openEdit(contact)}
            type="button"
          >
            <Pencil aria-hidden="true" className="mr-1 inline size-3" /> Edit
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
            disabled={actionBusy}
            onClick={() => setDeleting(contact)}
            type="button"
          >
            <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        actions={
          <>
            <Button
              className="h-9 px-3.5 text-xs"
              disabled={loading || reloading || actionBusy}
              onClick={() => {
                setNotice("");
                setActionError("");
                void refreshAll(true);
              }}
              type="button"
              variant="outline"
            >
              {loading || reloading ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              Refresh
            </Button>
            <Button
              className="h-9 px-3 text-[11px]"
              onClick={openAdd}
              type="button"
            >
              <Plus aria-hidden="true" />
              Add contact
            </Button>
          </>
        }
        description="Live contacts saved in MongoDB for your account. Create, edit, group and remove contacts; duplicate emails and phone numbers are prevented per owner."
        eyebrow="Contacts"
        title="Contacts"
      />

      {notice && (
        <div
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
          role="status"
        >
          {notice}
        </div>
      )}
      {actionError && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
          role="alert"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          hint="Live contacts in MongoDB"
          icon={Users}
          label="Total contacts"
          value={summary.total}
        />
        <StatCard
          hint="Assigned to a contact group"
          icon={UserCheck}
          label="Assigned"
          tone="mint"
          value={summary.assigned}
        />
        <StatCard
          hint="Not assigned to any group"
          icon={FolderOpen}
          label="Unassigned"
          tone="amber"
          value={summary.unassigned}
        />
        <StatCard
          hint="Contact groups owned by you"
          icon={UsersRound}
          label="Groups"
          tone="violet"
          value={groups.length}
        />
      </div>

      <section
        aria-label="Contacts list"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search contacts"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search name, email, phone or group…"
            value={search}
          />
          <select
            aria-label="Filter contacts by group"
            className="h-9 w-auto rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:border-blue-500"
            onChange={(event) => {
              setGroupFilter(event.target.value);
              setPage(1);
            }}
            value={groupFilter}
          >
            <option value="all">All groups</option>
            <option value="unassigned">Unassigned</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </div>
        {loading ? (
          <LoadingState label="Loading contacts from MongoDB…" />
        ) : loadError ? (
          <ErrorState
            action={
              <Button
                className="h-9 px-3.5 text-xs"
                onClick={() => void refreshAll(true)}
                type="button"
              >
                Try again
              </Button>
            }
            message={loadError}
            title="Contacts could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live contacts from MongoDB"
              columns={columns}
              emptyMessage="No contacts match the current search and group filter. Use Add contact to create the first contact."
              emptyTitle="No contacts found"
              getRowId={(row) => row.id}
              rows={paged.rows}
            />
            <TablePagination
              itemLabel="contacts"
              onPageChange={setPage}
              page={paged.page}
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      {formOpen && (
        <ContactFormDialog
          busy={formBusy}
          contact={editing}
          error={formError}
          groups={groups}
          key={editing?.id ?? "new-contact"}
          onCancel={() => {
            if (!formBusy) {
              setFormOpen(false);
              setEditing(null);
            }
          }}
          onSubmit={(payload) => void handleSubmitContact(payload)}
        />
      )}

      {viewing && (
        <ContactDetailsDialog
          contact={viewing}
          onCancel={() => setViewing(null)}
        />
      )}

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel="Delete contact"
        description={
          deleting
            ? `Delete "${deleting.name}" (${deleting.email})? This removes the contact from MongoDB and is audited.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        open={deleting !== null}
        title="Delete contact?"
        tone="danger"
      />
    </>
  );
}
