"use client";
import { useSession } from "next-auth/react";
import React, { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useGetRolesQuery } from "@/redux/api/roleApi";
import {
  useCreateUserMutation,
  useGetUserTypesQuery,
} from "@/redux/api/userApi";
import { CreateUserPayload } from "@/redux/types/user";
import { Check, ChevronDown, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useGetSectorNodesWithFlatChildrenQuery } from "@/redux/api/sectorNodeApi";
import { SectorNode } from "@/redux/types/sectorNode";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { firstError, hasErrors, rules, type FormErrors, serverFieldErrors } from "@/utils/validation";

type UserField = "fullName" | "email" | "phoneNumber" | "roles";
const labelClass = "dark:text-golden-bright block text-sm text-golden-dark font-medium";

interface CreateUserModalProps {
  user_type?: string;
  sector_node_id?: string;
  isOpen: boolean;
  onClose: () => void;
}

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  user_type,
  sector_node_id,
  isOpen,
  onClose,
}) => {
  const { data: session, status } = useSession();
  // console.log("session: ", session)
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [sectorId, setSectorId] = useState("");
  const [departments, setDepartments] = useState<SectorNode[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [errors, setErrors] = useState<FormErrors<UserField>>({});

  const clearError = (field: UserField) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const { data: rolesResponse } = useGetRolesQuery();
  const { data = [] } = useGetSectorNodesWithFlatChildrenQuery();
  const { data: userTypes = [] } = useGetUserTypesQuery();


  const roles = rolesResponse || [];
  const sectors = data.map((item) => ({
    ...item.sector,
    children: item.children || [],
  }));

  const [createUser, { isLoading }] = useCreateUserMutation();
  const userTypeId = userTypes?.find(
    (type: any) => type.name === user_type
  )?.user_type_id;

  const handleSectorChange = (value: string) => {
    setSectorId(value);
    setDepartmentId("");
    const selectedSector = sectors.find(
      (item) => item.sector_node_id === value
    );
    setDepartments(selectedSector?.children || []);
  };

  // Same rules as the backend create-user validator; all errors shown at once
  const validate = (): FormErrors<UserField> => ({
    fullName: firstError(
      rules.required(fullName, "Full name is required"),
      rules.minLength(fullName, 3, "Full name"),
      rules.maxLength(fullName, 100, "Full name"),
    ),
    email: firstError(rules.required(email, "Email is required"), rules.email(email)),
    phoneNumber: firstError(
      rules.required(phoneNumber, "Phone number is required"),
      rules.ethiopianPhone(phoneNumber),
    ),
    roles: rules.required(selectedRoles, "Select at least one role"),
  });

  const handleSubmit = async () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      focusFirstInvalid();
      return;
    }

    if (user_type && !userTypeId) {
      toast.error("User type not resolved yet");
      return;
    }

    const payload: CreateUserPayload = {
      full_name: fullName.trim(),
      email: email.trim(),
      role_ids: selectedRoles,
      user_type_id: userTypeId || "",
      ...(
        sector_node_id
          ? { sector_node_id }
          : sectorId
            ? { sector_node_id: sectorId }
            : {}
      ),
      ...(departmentId && { department_id: departmentId }),
      ...(phoneNumber && { phone_number: phoneNumber.replace(/\s+/g, "") }),
      ...(userTypeId && { user_type_id: userTypeId }),
    };

    try {
      await createUser(payload).unwrap();
      toast.success("User created successfully!");
      handleClose();
    } catch (error: any) {
      // Validation / "already exists" errors from the server go under their fields
      const fieldErrors = serverFieldErrors(error, { full_name: "fullName", email: "email", phone_number: "phoneNumber", role_ids: "roles" });
      if (fieldErrors) {
        setErrors(fieldErrors);
        focusFirstInvalid();
        return;
      }
      toast.error(error?.data?.message || "Failed to create user");
    }
  };

  const handleClose = () => {
    setFullName("");
    setEmail("");
    setPhoneNumber("");
    setSelectedRoles([]);
    setErrors({});
    onClose();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) handleClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={handleBackdropClick}
    >
      <div className="dark:bg-card bg-white p-6 rounded-2xl w-full max-w-[700px] shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-primary">Create User</h2>
          <button
            onClick={handleClose}
            className="dark:hover:text-muted-foreground text-primary hover:text-gray-600 transition"
          >
            <XIcon className="w-6 h-6 cursor-pointer" />
          </button>
        </div>

        {/* Content */}
        <div className="w-full flex flex-col space-y-4">
          {/* User Detail */}
          <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4  mt-2 pr-2">
            {/* Sector Selection (only if not passed from parent) */}
            {!sector_node_id && user_type === "internal" && (
              <div className="w-full">
                <Select
                  value={sectorId} onValueChange={handleSectorChange} disabled={isLoading}
                >
                  <Field label="Sector" labelClassName={labelClass}>
                    <SelectTrigger className="dark:bg-card w-full h-12 border border-golden-dark focus:ring focus:ring-golden-dark focus:border-transparent rounded-md transition-all duration-200 outline-none px-4 py-3 text-primary bg-white">
                      <SelectValue placeholder="Select Sector" />
                    </SelectTrigger>
                  </Field>

                  <SelectContent className="dark:bg-card text-primary bg-white max-h-64 overflow-y-auto">
                    {sectors.map((s: any) => (
                      <SelectItem
                        key={s.sector_node_id}
                        value={s.sector_node_id}
                      >
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {/* Department Selection */}
            <div className="w-full">
              <Select
                value={departmentId}
                onValueChange={setDepartmentId}
                disabled={!sectorId || isLoading}
              >
                <Field label="Department" labelClassName={labelClass}>
                  <SelectTrigger className="dark:bg-card w-full h-12 border border-golden-dark focus:ring focus:ring-golden-dark focus:border-transparent rounded-md transition-all duration-200 outline-none px-4 py-3 text-primary bg-white">
                    <SelectValue placeholder="Select Department" />
                  </SelectTrigger>
                </Field>

                <SelectContent className="dark:bg-card text-primary bg-white max-h-64 overflow-y-auto">
                  {departments.map((dept) => (
                    <SelectItem
                      key={dept.sector_node_id}
                      value={dept.sector_node_id}
                    >
                      {dept.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Field label="Full Name" required error={errors.fullName} labelClassName={labelClass}>
              <Input
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearError("fullName");
                }}
                placeholder="John Doe"
                className="w-full h-12 border border-golden-dark "
              />
            </Field>
            <Field
              label="Phone Number"
              required
              error={errors.phoneNumber}
              description="Format: +2519XXXXXXXX or 09XXXXXXXX"
              labelClassName={labelClass}
            >
              <Input
                type="tel"
                inputMode="tel"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                  clearError("phoneNumber");
                }}
                placeholder="+2519XXXXXXXX"
                className="w-full h-12 border border-golden-dark "
              />
            </Field>
            <Field label="Email" required error={errors.email} labelClassName={labelClass}>
              <Input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearError("email");
                }}
                placeholder="john@example.com"
                className="w-full h-12 border border-golden-dark"
              />
            </Field>
            {/* ROLE */}
            {/* ROLE MULTI SELECT */}

            <div className="w-full">
              <Popover>
                <Field label="Role" required error={errors.roles} labelClassName={labelClass}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="dark:bg-card dark:hover:bg-accent w-full max-h-28 min-h-12 h-fit border border-golden-dark p-2 rounded-md text-primary bg-white hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-golden-dark aria-invalid:border-destructive transition-all duration-200"
                  >
                    <div className="flex flex-wrap items-center gap-2 w-full">
                      {selectedRoles.length === 0 && (
                        <span className="dark:text-muted-foreground text-sm w-full justify-between text-gray-400 flex items-center gap-2">
                          Select Role
                          <ChevronDown className="h-4 w-4 ml-auto" />
                        </span>
                      )}

                      {selectedRoles.map((roleId) => {
                        const r = roles.find(
                          (rr: any) => rr.role_id === roleId
                        );
                        if (!r) return null;

                        return (
                          <span
                            key={roleId}
                            className="inline-flex items-center gap-1 rounded-sm justify-center bg-primary/10 text-primary pl-2  text-xs"
                          >
                            <span className="truncate max-w-[120px] py-1">
                              {r.name}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRoles((prev) =>
                                  prev.filter((id) => id !== roleId)
                                );
                              }}
                              className="flex px-1 rounded-r-sm items-center justify-center py-1  hover:text-white  hover:bg-red-500 transition-colors"
                              aria-label={`Remove ${r.name}`}
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          </span>
                        );
                      })}
                      {selectedRoles.length > 0 && (
                        <ChevronDown className="dark:text-muted-foreground h-4 w-4 ml-auto text-gray-400" />
                      )}
                    </div>
                  </button>
                </PopoverTrigger>
                </Field>

                <PopoverContent
                  className="dark:bg-card w-[300px] p-2 bg-white"
                  align="start"
                >
                  <div className="max-h-64 overflow-y-auto">
                    {roles
                      .filter((r: any) => !selectedRoles.includes(r.role_id))
                      .map((r: any) => (
                        <button
                          key={r.role_id}
                          type="button"
                          onClick={() => {
                            setSelectedRoles((prev) => [...prev, r.role_id]);
                            clearError("roles");
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-primary hover:bg-primary/10 rounded-md cursor-pointer transition-colors"
                        >
                          <span className="block truncate">{r.name}</span>
                        </button>
                      ))}
                    {roles.filter(
                      (r: any) => !selectedRoles.includes(r.role_id)
                    ).length === 0 && (
                        <div className="dark:text-muted-foreground px-3 py-2 text-sm text-gray-400 text-center">
                          All roles selected
                        </div>
                      )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end space-x-3 mt-6 pt-4 border-t">
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isLoading}
            className="min-w-24"
          >
            {isLoading ? "Creating..." : "Create"}
          </Button>
        </div>
      </div>
    </div>
  );
};
