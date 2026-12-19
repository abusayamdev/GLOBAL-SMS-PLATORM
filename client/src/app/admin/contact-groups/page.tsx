"use client";

// Live Admin Contact Groups page. Lists owner-scoped groups + contacts from
// MongoDB, supports search/pagination, create/edit/delete, and a Manage panel
// where assigned contacts are saved immediately through the contacts API.
// Deleting a group unassigns its contacts without deleting them.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FolderOpen,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  UserCheck,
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
import {
  ContactGroupFormDialog,
  type ContactGroupFormPayload,
} from "@/components/contacts/contact-group-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  createContactGroup,
  deleteContactGroup,
  fetchContactGroups,
  fetchContacts,
  formatContactDate,
  updateContact,
  updateContactGroup,
  type ContactGroupRecord,
  type ContactGroupSummary,
  type ContactRecord,
} from "@/lib/contacts-api";

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

export default function AdminContactGroupsPage() {
  const [groups, setGroups] = useState<ContactGroupRecord[]>([]);
  const [groupSummary, setGroupSummary] = useState<ContactGroupSummary>({
    total: 0,
    membersAssigned: 0,
  });
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContactGroupRecord | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleting, setDeleting] = useState<ContactGroupRecord | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignmentNotice, setAssignmentNotice] = useState("");
  const [assignmentError, setAssignmentError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchContactGroups(controller.signal),
      fetchContacts(controller.signal),
    ])
      .then(([groupsData, contactsData]) => {
        if (controller.signal.aborted) return;
        setGroups(groupsData.groups);
        setGroupSummary(groupsData.summary);
        setContacts(contactsData.contacts);
        setLoadError("");
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setLoadError(
          errorMessage(caught, "Contact groups could not be loaded from MongoDB.")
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
      const [groupsData, contactsData] = await Promise.all([
        fetchContactGroups(),
        fetchContacts(),
      ]);
      setGroups(groupsData.groups);
      setGroupSummary(groupsData.summary);
      setContacts(contactsData.contacts);
      setLoadError("");
    } catch (caught) {
      setLoadError(
        errorMessage(caught, "Contact groups could not be loaded from MongoDB.")
      );
    } finally {
      if (showSpinner) setReloading(false);
    }
  }

  const filteredGroups = useMemo(() => {
    return groups.filter((group) => {
      const haystack = `${group.name} ${group.description}`.toLowerCase();
      return !search.trim() || haystack.includes(search.trim().toLowerCase());
    });
  }, [groups, search]);

  const paged = paginate(filteredGroups, page, 8);
  const selectedGroup =
    groups.find((group) => group.id === selectedGroupId) ?? null;
  const unassignedContacts = contacts.filter((contact) => contact.groupId === null).length;

  function openAdd() {
    setEditing(null);
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(group: ContactGroupRecord) {
    setEditing(group);
    setFormError("");
    setFormOpen(true);
  }

  async function handleSubmitGroup(payload: ContactGroupFormPayload) {
    setFormBusy(true);
    setFormError("");
    setNotice("");
    setActionError("");
    try {
      if (editing) {
        await updateContactGroup(editing.id, payload);
        setNotice(`${payload.name} was updated.`);
      } else {
        await createContactGroup(payload);
        setNotice(`${payload.name} was created.`);
      }
      setFormOpen(false);
      setEditing(null);
      await refreshAll();
      setPage(1);
    } catch (caught) {
      setFormError(errorMessage(caught, "Unable to save the contact group."));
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
      const result = await deleteContactGroup(target.id);
      setNotice(
        `${target.name} was deleted; ${result.unassignedCount} contact${result.unassignedCount === 1 ? "" : "s"} unassigned.`
      );
      if (selectedGroupId === target.id) {
        setSelectedGroupId(null);
        setAssignmentNotice("");
        setAssignmentError("");
      }
      await refreshAll();
    } catch (caught) {
      setActionError(
        errorMessage(caught, "Unable to delete the contact group.")
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAssign(contact: ContactRecord, checked: boolean) {
    if (!selectedGroup) return;
    setAssigningId(contact.id);
    setAssignmentNotice("");
    setAssignmentError("");
    try {
      await updateContact(contact.id, {
        groupId: checked ? selectedGroup.id : null,
      });
      setAssignmentNotice(
        checked
          ? `${contact.name} was assigned to ${selectedGroup.name}.`
          : `${contact.name} was removed from ${selectedGroup.name}.`
      );
      await refreshAll();
    } catch (caught) {
      setAssignmentError(
        errorMessage(caught, "Unable to update contact group assignment.")
      );
    } finally {
      setAssigningId(null);
    }
  }

  const columns: DataTableColumn<ContactGroupRecord>[] = [
    {
      key: "group",
      header: "Group",
      render: (group) => (
        <>
          <span className="font-semibold text-slate-800">{group.name}</span>
          <span className="mt-0.5 block max-w-[360px] text-[10px] text-slate-500">
            {group.description || "No description"}
          </span>
        </>
      ),
    },
    {
      key: "members",
      header: "Members",
      render: (group) => (
        <Badge variant={group.memberCount > 0 ? "info" : "outline"}>
          {group.memberCount} contact{group.memberCount === 1 ? "" : "s"}
        </Badge>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      render: (group) => formatContactDate(group.updatedAt),
    },
    {
      key: "actions",
      header: "Actions",
      render: (group) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
            onClick={() => {
              setSelectedGroupId(group.id);
              setAssignmentNotice("");
              setAssignmentError("");
            }}
            type="button"
          >
            <Settings2 aria-hidden="true" className="mr-1 inline size-3" /> Manage
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-50"
            disabled={actionBusy}
            onClick={() => openEdit(group)}
            type="button"
          >
            <Pencil aria-hidden="true" className="mr-1 inline size-3" /> Edit
          </button>
          <button
            className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
            disabled={actionBusy}
            onClick={() => setDeleting(group)}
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
              Create group
            </Button>
          </>
        }
        description="Live contact groups saved in MongoDB for your account. Organize contacts into groups and manage membership; deleting a group only unassigns its contacts."
        eyebrow="Contact Groups"
        title="Contact Groups"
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          hint="Groups owned by your account"
          icon={UsersRound}
          label="Total groups"
          value={groupSummary.total}
        />
        <StatCard
          hint="Contacts assigned to a group"
          icon={UserCheck}
          label="Assigned contacts"
          tone="mint"
          value={groupSummary.membersAssigned}
        />
        <StatCard
          hint="Contacts not in any group"
          icon={FolderOpen}
          label="Unassigned contacts"
          tone="amber"
          value={unassignedContacts}
        />
      </div>

      <section
        aria-label="Contact groups list"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 pt-4 pb-3">
          <TableSearch
            label="Search contact groups"
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Search group name or description…"
            value={search}
          />
        </div>
        {loading ? (
          <LoadingState label="Loading contact groups from MongoDB…" />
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
            title="Contact groups could not be loaded"
          />
        ) : (
          <>
            <DataTable
              caption="Live contact groups from MongoDB"
              columns={columns}
              emptyMessage="No contact groups match the current search. Use Create group to add your first group."
              emptyTitle="No contact groups found"
              getRowId={(row) => row.id}
              rows={paged.rows}
            />
            <TablePagination
              itemLabel="groups"
              onPageChange={setPage}
              page={paged.page}
              showSampleLabel={false}
              totalItems={paged.totalItems}
              totalPages={paged.totalPages}
            />
          </>
        )}
      </section>

      <section
        aria-labelledby="group-details-title"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2
              className="text-sm font-semibold tracking-tight text-slate-900"
              id="group-details-title"
            >
              {selectedGroup
                ? `Group membership — ${selectedGroup.name}`
                : "Group membership & contact assignment"}
            </h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">
              {selectedGroup
                ? `${selectedGroup.description || "No description"} · ${selectedGroup.memberCount} member${selectedGroup.memberCount === 1 ? "" : "s"}. Changes are saved immediately to MongoDB.`
                : "Choose Manage on a group to assign or remove contacts. Each contact can belong to one group."}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4"
          >
            <UsersRound />
          </span>
        </div>

        {selectedGroup ? (
          <div className="grid gap-3">
            {assignmentNotice && (
              <div
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-800"
                role="status"
              >
                {assignmentNotice}
              </div>
            )}
            {assignmentError && (
              <div
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-700"
                role="alert"
              >
                {assignmentError}
              </div>
            )}
            {contacts.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-500">
                No contacts yet. Add contacts first from the{" "}
                <Link
                  className="font-semibold text-blue-600 hover:underline"
                  href="/admin/contacts"
                >
                  Contacts page
                </Link>
                .
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {contacts.map((contact) => {
                  const checked = contact.groupId === selectedGroup.id;
                  const busy = assigningId !== null || actionBusy;
                  return (
                    <div
                      className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2"
                      key={contact.id}
                    >
                      <Checkbox
                        checked={checked}
                        disabled={busy}
                        id={`group-contact-${contact.id}`}
                        onCheckedChange={(nextChecked) =>
                          void handleAssign(contact, nextChecked === true)
                        }
                      />
                      <Label
                        className="grid cursor-pointer gap-0.5 text-[11px] font-normal text-slate-700"
                        htmlFor={`group-contact-${contact.id}`}
                      >
                        <strong className="font-semibold text-slate-800">
                          {contact.name}
                          {assigningId === contact.id ? " …" : ""}
                        </strong>
                        <span className="text-[10px] text-slate-500">
                          {contact.phone} · {contact.email}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {contact.groupName
                            ? `Current group: ${contact.groupName}`
                            : "Currently unassigned"}
                        </span>
                      </Label>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <p className="text-[10px] leading-5 text-slate-500">
            No group selected. Group listing, creation and membership
            management are available above using live MongoDB data.
          </p>
        )}
      </section>

      {formOpen && (
        <ContactGroupFormDialog
          busy={formBusy}
          error={formError}
          group={editing}
          key={editing?.id ?? "new-group"}
          onCancel={() => {
            if (!formBusy) {
              setFormOpen(false);
              setEditing(null);
            }
          }}
          onSubmit={(payload) => void handleSubmitGroup(payload)}
        />
      )}

      <ConfirmDialog
        cancelLabel="Cancel"
        confirmLabel="Delete group"
        description={
          deleting
            ? `Delete "${deleting.name}"? It has ${deleting.memberCount} contact${deleting.memberCount === 1 ? "" : "s"}; they will be unassigned from the group but not deleted. This is audited.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        open={deleting !== null}
        title="Delete contact group?"
        tone="danger"
      />
    </>
  );
}
