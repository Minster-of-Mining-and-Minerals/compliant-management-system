"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Loader2, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import { useGetUserByIdQuery, useUpdateUserMutation } from "@/redux/api/userApi";
import { useGetSectorNodesWithFlatChildrenQuery } from "@/redux/api/sectorNodeApi";
import { UpdateUserPayload } from "@/redux/types/user";
import { firstError, hasErrors, rules, type FormErrors, serverFieldErrors } from "@/utils/validation";

interface EditUserModalProps {
  /** User to edit; the modal is open while this is set. */
  userId: string | null;
  /** Internal users also have a sector and department. */
  userType: "internal" | "external";
  onClose: () => void;
}

const labelClass = "dark:text-foreground text-sm font-semibold text-slate-700";
const fieldClass = "dark:border-border dark:bg-card dark:text-foreground h-11 w-full border-slate-300 bg-white text-slate-900";

type FormState = {
  fullName: string;
  email: string;
  phoneNumber: string;
  sectorId: string;
  departmentId: string;
  roleIds: string[];
  isActive: boolean;
};

export const EditUserModal: React.FC<EditUserModalProps> = ({ userId, userType, onClose }) => {
  const isOpen = Boolean(userId);
  const { data: user, isFetching: loadingUser, isError } = useGetUserByIdQuery(userId ?? "", {
    skip: !userId,
    refetchOnMountOrArgChange: true,
  });
  const { data: roles = [] } = useGetRolesQuery();
  const { data: sectorData = [] } = useGetSectorNodesWithFlatChildrenQuery(undefined, {
    skip: userType !== "internal",
  });
  const [updateUser, { isLoading: saving }] = useUpdateUserMutation();

  const sectors = useMemo(
    () => sectorData.map((item: any) => ({ ...item.sector, children: item.children || [] })),
    [sectorData]
  );

  const [initial, setInitial] = useState<FormState | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<FormErrors<"fullName" | "email" | "phoneNumber" | "roleIds">>({});

  // Prefill once the user is loaded
  useEffect(() => {
    if (!user || !isOpen) return;
    const u = user as any;
    const state: FormState = {
      fullName: u.full_name ?? "",
      email: u.email ?? "",
      phoneNumber: u.phone_number ?? "",
      sectorId: u.sector_node_id ?? "",
      departmentId: u.department_id ?? "",
      roleIds: (u.roles ?? []).map((r: any) => r.role_id),
      isActive: Boolean(u.is_active),
    };
    setInitial(state);
    setForm(state);
  }, [user, isOpen]);

  // Clear the form when the modal closes so the next user starts fresh
  useEffect(() => {
    if (!isOpen) {
      setInitial(null);
      setForm(null);
      setErrors({});
    }
  }, [isOpen]);

  const departments = useMemo(
    () => sectors.find((s: any) => s.sector_node_id === form?.sectorId)?.children ?? [],
    [sectors, form?.sectorId]
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setErrors((prev) => (key in prev ? { ...prev, [key]: undefined } : prev));
  };

  const handleSubmit = async () => {
    if (!form || !initial || !userId) return;

    // Same rules as the backend update-user validator; all errors shown at once
    const phoneChanged = form.phoneNumber.trim() !== initial.phoneNumber;
    const nextErrors = {
      fullName: firstError(
        rules.required(form.fullName, "Full name is required"),
        rules.minLength(form.fullName, 3, "Full name"),
        rules.maxLength(form.fullName, 100, "Full name"),
      ),
      email: firstError(rules.required(form.email, "Email is required"), rules.email(form.email)),
      phoneNumber:
        phoneChanged && form.phoneNumber.trim() ? rules.ethiopianPhone(form.phoneNumber) : undefined,
      roleIds: rules.required(form.roleIds, "Select at least one role"),
    };
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      focusFirstInvalid();
      return;
    }

    // Send only what changed
    const data: UpdateUserPayload = {};
    if (form.fullName.trim() !== initial.fullName) data.full_name = form.fullName.trim();
    if (form.email.trim() !== initial.email) data.email = form.email.trim();
    if (phoneChanged) data.phone_number = form.phoneNumber.replace(/\s+/g, "");
    if (form.isActive !== initial.isActive) data.is_active = form.isActive;
    if (userType === "internal") {
      if (form.sectorId && form.sectorId !== initial.sectorId) data.sector_node_id = form.sectorId;
      if (form.departmentId && form.departmentId !== initial.departmentId) data.department_id = form.departmentId;
    }
    const sameRoles =
      form.roleIds.length === initial.roleIds.length &&
      form.roleIds.every((id) => initial.roleIds.includes(id));
    if (!sameRoles) data.role_ids = form.roleIds;

    if (Object.keys(data).length === 0) {
      toast.info("No changes to save");
      return;
    }

    try {
      await updateUser({ id: userId, data }).unwrap();
      toast.success("User updated successfully");
      onClose();
    } catch (error: any) {
      // Validation / "already exists" errors from the server go under their fields
      const fieldErrors = serverFieldErrors(error, { full_name: "fullName", email: "email", phone_number: "phoneNumber", role_ids: "roleIds" });
      if (fieldErrors) {
        setErrors(fieldErrors);
        focusFirstInvalid();
        return;
      }
      toast.error(error?.data?.message || "Failed to update user");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[700px]">
        <DialogHeader>
          <DialogTitle className="text-xl text-primary">Edit User</DialogTitle>
          <DialogDescription>Update this user&apos;s details, roles and status.</DialogDescription>
        </DialogHeader>

        {loadingUser || !form ? (
          <div className="flex min-h-[240px] items-center justify-center">
            {isError ? (
              <p role="alert" className="text-sm text-destructive">Failed to load user.</p>
            ) : (
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 py-2 md:grid-cols-2">
            <Field label="Full Name" required error={errors.fullName} labelClassName={labelClass}>
              <Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} className={fieldClass} />
            </Field>
            <Field
              label="Phone Number"
              error={errors.phoneNumber}
              description="Format: +2519XXXXXXXX or 09XXXXXXXX"
              labelClassName={labelClass}
            >
              <Input
                type="tel"
                inputMode="tel"
                value={form.phoneNumber}
                onChange={(e) => set("phoneNumber", e.target.value)}
                placeholder="+2519XXXXXXXX"
                className={fieldClass}
              />
            </Field>
            <Field label="Email" required error={errors.email} labelClassName={labelClass} className="md:col-span-2">
              <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} className={fieldClass} />
            </Field>

            {userType === "internal" && (
              <>
                <div>
                  <Select
                    value={form.sectorId}
                    onValueChange={(v) => setForm((prev) => (prev ? { ...prev, sectorId: v, departmentId: "" } : prev))}
                  >
                    <Field label="Sector" labelClassName={labelClass}>
                      <SelectTrigger className={fieldClass}>
                        <SelectValue placeholder="Select sector" />
                      </SelectTrigger>
                    </Field>
                    <SelectContent className="dark:bg-card max-h-64 bg-white">
                      {sectors.map((s: any) => (
                        <SelectItem key={s.sector_node_id} value={s.sector_node_id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Select
                    value={form.departmentId}
                    onValueChange={(v) => set("departmentId", v)}
                    disabled={!form.sectorId || departments.length === 0}
                  >
                    <Field label="Department" labelClassName={labelClass}>
                      <SelectTrigger className={fieldClass}>
                        <SelectValue placeholder={departments.length ? "Select department" : "No departments"} />
                      </SelectTrigger>
                    </Field>
                    <SelectContent className="dark:bg-card max-h-64 bg-white">
                      {departments.map((d: any) => (
                        <SelectItem key={d.sector_node_id} value={d.sector_node_id}>{d.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            {/* Roles (multi-select) */}
            <div className="md:col-span-2">
              <Popover>
                <Field label="Roles" required error={errors.roleIds} labelClassName={labelClass}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="dark:border-border dark:bg-card dark:hover:bg-accent flex min-h-11 w-full flex-wrap items-center gap-2 rounded-md border border-slate-300 bg-white p-2 text-left hover:bg-slate-50 aria-invalid:border-destructive"
                  >
                    {form.roleIds.length === 0 && <span className="dark:text-muted-foreground text-sm text-slate-400">Select roles</span>}
                    {form.roleIds.map((id) => {
                      const r = roles.find((rr: any) => rr.role_id === id);
                      if (!r) return null;
                      return (
                        <span key={id} className="inline-flex items-center gap-1 rounded bg-primary/10 pl-2 text-xs font-medium text-primary">
                          <span className="max-w-[140px] truncate py-1">{r.name}</span>
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label={`Remove ${r.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              set("roleIds", form.roleIds.filter((x) => x !== id));
                            }}
                            className="flex items-center rounded-r px-1 py-1 hover:bg-red-500 hover:text-white"
                          >
                            <XIcon className="h-3 w-3" />
                          </span>
                        </span>
                      );
                    })}
                    <ChevronDown className="dark:text-muted-foreground ml-auto h-4 w-4 text-slate-400" />
                  </button>
                </PopoverTrigger>
                </Field>
                <PopoverContent className="dark:bg-card w-[300px] bg-white p-2" align="start">
                  <div className="max-h-64 overflow-y-auto">
                    {roles.map((r: any) => {
                      const selected = form.roleIds.includes(r.role_id);
                      return (
                        <button
                          key={r.role_id}
                          type="button"
                          onClick={() =>
                            set("roleIds", selected ? form.roleIds.filter((x) => x !== r.role_id) : [...form.roleIds, r.role_id])
                          }
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-primary hover:bg-primary/10"
                        >
                          <span className={`flex h-4 w-4 items-center justify-center rounded border ${selected ? "border-primary bg-primary text-primary-foreground" : "dark:border-border border-slate-300"}`}>
                            {selected && <Check className="h-3 w-3" />}
                          </span>
                          <span className="truncate">{r.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Status */}
            <div className="dark:border-border dark:bg-muted flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 md:col-span-2">
              <div>
                <p className="dark:text-foreground text-sm font-semibold text-slate-800">Active account</p>
                <p className="dark:text-muted-foreground text-xs text-slate-500">Inactive users cannot sign in.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.isActive}
                aria-label="Active account"
                onClick={() => set("isActive", !form.isActive)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${form.isActive ? "bg-primary" : "dark:bg-accent bg-slate-300"}`}
              >
                <span
                  className={`dark:bg-card absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${form.isActive ? "translate-x-[22px]" : "translate-x-0.5"}`}
                />
              </button>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 border-t pt-4">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !form} className="min-w-28">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
