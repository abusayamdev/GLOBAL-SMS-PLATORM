"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Settings2, Trash2, UsersRound } from "lucide-react";
import { ConfirmDialog, FormDialog } from "@/components/dashboard/dialogs";
import { DemoTag, PageHeader } from "@/components/dashboard/primitives";
import { demoContacts, demoContactGroups } from "@/lib/demo-data";

type GroupRow = (typeof demoContactGroups)[number];
type ContactRow = (typeof demoContacts)[number];

export default function AdminContactGroupsPage() {
  const [groups, setGroups] = useState<GroupRow[]>(demoContactGroups);
  const [contacts, setContacts] = useState<ContactRow[]>(demoContacts);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formError, setFormError] = useState("");
  const [deleting, setDeleting] = useState<GroupRow | null>(null);
  const [notice, setNotice] = useState("");

  const memberCount = (groupName: string) =>
    contacts.filter((contact) => contact.group === groupName).length;

  const selectedGroup = groups.find((group) => group.id === selectedGroupId) ?? null;

  function openAdd() {
    setEditingId(null);
    setFormName("");
    setFormDescription("");
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(group: GroupRow) {
    setEditingId(group.id);
    setFormName(group.name);
    setFormDescription(group.description);
    setFormError("");
    setFormOpen(true);
  }

  function submitForm() {
    const name = formName.trim();
    if (!name) {
      setFormError("Enter a group name.");
      return;
    }
    const duplicate = groups.some(
      (group) => group.id !== editingId && group.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      setFormError("A group with this name already exists in the demo list.");
      return;
    }
    if (editingId) {
      setGroups((current) =>
        current.map((group) =>
          group.id === editingId
            ? { ...group, name, description: formDescription.trim(), updatedAt: "2026-12-19" }
            : group
        )
      );
      setNotice("UI preview only — the group edit exists in local demo state and was not saved to a database.");
    } else {
      setGroups((current) => [
        ...current,
        {
          id: `GRP-DEMO-${current.length + 1}`,
          name,
          description: formDescription.trim() || "Sample group description.",
          members: 0,
          updatedAt: "2026-12-19",
        },
      ]);
      setNotice("UI preview only — the new group exists in local demo state and was not saved to a database.");
    }
    setFormOpen(false);
  }

  const selectedContacts = useMemo(
    () => (selectedGroup ? contacts : []),
    [contacts, selectedGroup]
  );

  return (
    <>
      <PageHeader
        description="Create, edit and organize contact groups. Membership changes and group edits in this preview are kept only in local page state."
        eyebrow="Contact Groups"
        actions={
          <>
            <DemoTag />
            <button className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-[11px] font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 bg-blue-600 text-white hover:bg-blue-700" onClick={openAdd} type="button">
              <Plus aria-hidden="true" /> Create group
            </button>
          </>
        }
        title="Contact Groups"
      />

      {notice && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="status">{notice}</div>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs" aria-label="Contact groups list">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-[11px] [&_td]:border-b [&_td]:border-slate-100 [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle [&_td]:text-slate-600 [&_th]:border-t [&_th]:border-b [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[10px] [&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-slate-500 [&_th]:uppercase [&_tbody_tr:hover]:bg-slate-50/70 [&_tbody_tr:last-child_td]:border-b-0">
            <caption className="sr-only">Sample contact groups</caption>
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col">Members</th>
                <th scope="col">Updated</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id}>
                  <td>
                    <span className="font-semibold text-slate-800">{group.name}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-400">{group.description}</span>
                  </td>
                  <td><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-slate-600">{memberCount(group.name)} sample</span></td>
                  <td>{group.updatedAt}</td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50"
                        onClick={() => setSelectedGroupId(group.id)}
                        type="button"
                      >
                        <Settings2 aria-hidden="true" className="mr-1 inline size-3" /> Manage
                      </button>
                      <button className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50" onClick={() => openEdit(group)} type="button">
                        <Pencil aria-hidden="true" className="mr-1 inline size-3" /> Edit
                      </button>
                      <button
                        className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 text-red-600 hover:bg-red-50"
                        onClick={() => setDeleting(group)}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" className="mr-1 inline size-3" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs" aria-labelledby="group-details-title">
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <h2 id="group-details-title">
              {selectedGroup ? `Group details · ${selectedGroup.name}` : "Group details & contact assignment"}
            </h2>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">
              {selectedGroup
                ? `${selectedGroup.description} · ${memberCount(selectedGroup.name)} sample member(s)`
                : "Choose “Manage” on a group to preview its details and assignment interface."}
            </p>
          </div>
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 [&_svg]:size-4" aria-hidden="true"><UsersRound /></span>
        </div>
        {selectedGroup ? (
          <div className="grid gap-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-800" role="note">
              Demo assignment preview — checking or unchecking a contact updates local
              page state only and is not saved to the database.
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {selectedContacts.map((contact) => {
                const checked = contact.group === selectedGroup.name;
                return (
                  <label className="flex items-center gap-2 text-xs text-slate-700 rounded-lg border border-[#e8eef7] bg-[#fafbfd] px-3 py-2" key={contact.id}>
                    <input
                      checked={checked}
                      onChange={(event) => {
                        const nextGroup = event.target.checked ? selectedGroup.name : "Unassigned";
                        setContacts((current) =>
                          current.map((item) =>
                            item.id === contact.id ? { ...item, group: nextGroup } : item
                          )
                        );
                      }}
                      type="checkbox"
                    />
                    <span className="grid gap-0.5">
                      <strong className="text-[11px] font-semibold text-navy">{contact.name}</strong>
                      <span className="text-[10px] text-muted-foreground">{contact.phone} · {contact.email}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-[10px] leading-5 text-slate-500">
            No group selected. Group listing, creation and membership preview are
            available above using sample fixtures.
          </p>
        )}
      </section>

      <FormDialog
        description="Group changes are local design-preview state only and are not persisted to MongoDB."
        onCancel={() => setFormOpen(false)}
        onSubmit={submitForm}
        open={formOpen}
        submitLabel={editingId ? "Update preview group" : "Create preview group"}
        title={editingId ? "Edit contact group" : "Create contact group"}
      >
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="group-form-name">Group name</label>
            <input
              aria-invalid={formError ? true : undefined}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none transition-colors placeholder:text-slate-400 read-only:bg-slate-50 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="group-form-name"
              onChange={(event) => setFormName(event.target.value)}
              type="text"
              value={formName}
            />
            {formError && <p className="text-[11px] text-red-700">{formError}</p>}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="group-form-description">Description</label>
            <textarea
              className="min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-3 focus-visible:ring-blue-500/15"
              id="group-form-description"
              onChange={(event) => setFormDescription(event.target.value)}
              value={formDescription}
            />
          </div>
        </div>
      </FormDialog>

      <ConfirmDialog
        confirmLabel="Delete preview group"
        description={
          deleting
            ? `Remove “${deleting.name}” from local demo state? Contacts assigned to it stay in the preview as “Unassigned”. No database record is changed.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            setGroups((current) => current.filter((group) => group.id !== deleting.id));
            setContacts((current) =>
              current.map((contact) =>
                contact.group === deleting.name ? { ...contact, group: "Unassigned" } : contact
              )
            );
            if (selectedGroupId === deleting.id) setSelectedGroupId(null);
            setNotice("UI preview only — the group was removed from local demo state only; no database record changed.");
          }
          setDeleting(null);
        }}
        open={deleting !== null}
        title="Delete contact group preview?"
        tone="danger"
      />
    </>
  );
}
