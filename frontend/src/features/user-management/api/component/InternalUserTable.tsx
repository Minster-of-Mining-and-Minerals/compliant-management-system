"use client";

import { useState, useEffect } from "react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Download, Plus, Eye, Edit, KeyRound } from "lucide-react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";

import type { FilterField, ActionButton } from "@/types/tableLayout";
import { useExportUsersMutation, useGetUsersQuery, useGetUserTypesQuery } from "@/redux/api/userApi";
import { User } from "@/redux/types/user";
import { formatStatus } from "@/utils/statusFormatter";
import { CreateUserModal } from "@/components/common/modals/CreateUserModal";
import { EditUserModal } from "@/components/common/modals/EditUserModal";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePermissions } from "@/hooks/usePermissions";
import { ResetPasswordDialog } from "@/components/common/modals/ResetPasswordDialog";

const getColumns = (
    onEdit: (user: User) => void,
    resetPasswordAction: (user: User) => React.ReactNode,
): ColumnDef<User>[] => [
    {
        accessorKey: "full_name",
        header: "Full Name",
        cell: ({ row }) => (
            <span className="font-medium text-primary dark:text-foreground">
                {row.getValue("full_name")}
            </span>
        ),
    },
    {
        accessorKey: "email",
        header: "Email",
        cell: ({ row }: any) => <div>{row.getValue("email")}</div>,
    },
    {
        accessorKey: "phone_number",
        header: "Phone Number",
        cell: ({ row }: any) => <div>{row.getValue("phone_number")}</div>,
    },
    // {
    //     id: "internalUserType",
    //     header: "User Type",
    //     cell: ({ row }) => {
    //         const type = row.original.internalUserType;
    //         return <span className="text-sm font-medium">{type?.name ?? "—"}</span>;
    //     },
    // },
    {
        id: "roles",
        header: "Role",
        cell: ({ row }) => {
            const roles = row.original.roles ?? [];
            if (roles.length === 0) {
                return <span className="text-sm text-muted-foreground">No role</span>;
            }
            return (
                <div className="flex flex-wrap gap-1">
                    {roles.map((role) => (
                        <span
                            key={role.role_id}
                            className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
                        >
                            {role.name}
                        </span>
                    ))}
                </div>
            );
        },
    },
    {
        id: "sector",
        header: "Sector",
        cell: ({ row }) => {
            const sector = row.original.sectorNode;
            return (
                <span className="text-sm font-medium">{sector?.name ?? "—"}</span>
            );
        },
    },
    {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => {
            const isActive = row.getValue("is_active") as boolean;
            return (
                <Badge className="text-white" status={isActive ? "active" : "inactive"}>
                    {formatStatus(isActive ? "Active" : "Inactive")}
                </Badge>
            );
        },
    },
    {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
            <div className="flex items-center gap-1">
                <Link href={`/users/list/${row.original.user_id}`}>
                    <Button variant="ghost" size="icon" title="View" aria-label="View user">
                        <Eye className="h-4 w-4" />
                    </Button>
                </Link>
                <Button variant="ghost" size="icon" title="Edit" aria-label="Edit user" onClick={() => onEdit(row.original)}>
                    <Edit className="h-4 w-4" />
                </Button>
                {resetPasswordAction(row.original)}
            </div>
        ),
    },
];

export interface UserTableProps {
    sideActions?: ActionButton[];
}

export default function InternalUserTable({ sideActions }: UserTableProps) {
    const t = useTranslations("AdminPasswordReset");
    const { can } = usePermissions();
    const { data: session } = useSession();
    const [resetUser, setResetUser] = useState<User | null>(null);
    const {
        data: userTypes = [],
        isLoading: isLoadingType,
        isError: typeError,
        refetch: refetchType,
    } = useGetUserTypesQuery();
    const userTypeId = userTypes?.find(
        (type: any) => type.name === "internal"
    )?.user_type_id;
    const searchParams = useSearchParams();
    const searchQuery = searchParams.get("search") || "";

    // Pagination states
    const [pageIndex, setPageIndex] = useState(0);
    const [pageSize, setPageSize] = useState(10);

    const {
        data: response,
        isLoading,
        isError,
        refetch,
    } = useGetUsersQuery({
        user_type_id: userTypeId,
        page: pageIndex + 1,
        limit: pageSize,
        search: searchQuery,
    });

    const users = response?.data ?? [];
    const totalPages = response?.meta?.totalPages ?? 0;
    const [exportUsers, { isLoading: exportLoading }] = useExportUsersMutation();

    // Reset page index when search changes
    useEffect(() => {
        setPageIndex(0);
    }, [searchQuery]);

    const [isModalOpen, setModalOpen] = useState(false);
    const [editUserId, setEditUserId] = useState<string | null>(null);
    const handlePagination = (index: number, size: number) => {
        setPageIndex(index);
        setPageSize(size);
    };

    // Filters
    const [statusFilter, setStatusFilter] = useState("");

    const filters: FilterField[] = [
        {
            key: "status",
            label: "Status",
            type: "multiselect",
            placeholder: "Select status",
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
                { label: "Active", value: "active" },
                { label: "Inactive", value: "inactive" },
            ],
        },
    ];

    // Actions
    const actions: ActionButton[] = [
        {
            label: "Export",
            icon: <Download className="h-4 w-4" />,
            variant: "outline",
            loading: exportLoading,
            // permissions: ["USER:EXPORT"],
            onClick: async () => {
                try {
                    const blob = await exportUsers().unwrap();
                    // Create download link
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "users.csv";
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                } catch (err) {
                    console.error("Export failed", err);
                }
            },
        },

        {
            label: "Create User",
            icon: <Plus className="h-4 w-4" />,
            variant: "default",
            onClick: () => setModalOpen(true),
            permissions: ["USERS:CREATE"],
        },
    ];

    // Apply filters locally (optional, ideally these should also be server-side)
    const filteredData = users.filter((role) => {
        if (statusFilter === "active") return role.is_active === true;
        if (statusFilter === "inactive") return role.is_active === false;
        return true;
    });

    return (
        <>
            <TableLayout
                actions={actions}
                sideActions={sideActions}
                filters={filters}
                filterColumnsPerRow={1}
            >
                <DataTable
                    columns={getColumns(
                        (user) => setEditUserId(user.user_id),
                        (user) => can("USERS:RESET_PASSWORD") &&
                            user.user_type_id === userTypeId &&
                            user.user_id !== session?.user?.id && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    title={t("action")}
                                    aria-label={t("forUser", { name: user.full_name })}
                                    onClick={() => setResetUser(user)}
                                >
                                    <KeyRound className="h-4 w-4" aria-hidden />
                                </Button>
                            ),
                    )}
                    data={filteredData}
                    totalPageCount={totalPages}
                    handlePagination={handlePagination}
                    tablePageSize={pageSize}
                    currentIndex={pageIndex}
                />
            </TableLayout>
            <CreateUserModal
                user_type="internal"
                isOpen={isModalOpen}
                onClose={() => setModalOpen(false)}
            />
            <EditUserModal
                userId={editUserId}
                userType="internal"
                onClose={() => setEditUserId(null)}
            />
            <ResetPasswordDialog user={resetUser} onClose={() => setResetUser(null)} />
        </>
    );
}
