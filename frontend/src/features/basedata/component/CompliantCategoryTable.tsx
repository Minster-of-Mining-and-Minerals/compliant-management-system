"use client";

import { useState } from "react";
import { DataTable } from "@/features/template/component/tableList/DataTable";
import { TableLayout } from "@/features/template/component/tableList/TableLayout";
import { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Eye, Edit, Trash, ToggleLeft, ToggleRight } from "lucide-react";
import { toast } from "sonner";
import type { FilterField, ActionButton } from "@/types/tableLayout";
import {
    useGetComplaintCategoriesQuery,
    useDeleteComplaintCategoryMutation,
    useToggleComplaintCategoryStatusMutation
} from "@/redux/api/complaintCategoryApi";
import { ComplaintCategory } from "@/redux/types/complaintCategory";
import Loading01 from "@/features/template/component/Loading/Loading01";
import { formatDate } from "@/utils/date";
import { CreateComplaintCategoryModal } from "@/components/common/modals/CreateComplaintCategoryModal";
import EditCategoryModal from "./EditCategoryModal";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

// A function so the row actions can open the table-level edit modal
export const getColumns = (onEdit: (category: ComplaintCategory) => void): ColumnDef<ComplaintCategory>[] => [
    {
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => (
            <span className="font-medium text-primary dark:text-foreground">
                {row.getValue("type")}
            </span>
        ),
    },
    {
        accessorKey: "name",
        header: "Category Name",
        cell: ({ row }) => (
            <div className="flex flex-col">
                <span className="font-medium text-primary dark:text-foreground">{row.getValue("name")}</span>
                {/* Amharic name (or a hint that it's missing, so admins can fill it in) */}
                {row.original.name_am ? (
                    <span lang="am" className="text-xs text-muted-foreground">{row.original.name_am}</span>
                ) : (
                    <span className="dark:text-amber-300 text-xs italic text-amber-600">No Amharic name</span>
                )}
            </div>
        ),
    },
    {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
            <div className="max-w-[300px] truncate text-muted-foreground">
                {row.getValue("description") || "—"}
            </div>
        ),
    },
    {
        accessorKey: "complaints",
        header: "Complaints",
        cell: ({ row }) => {
            const complaints = row.original.complaints || [];
            return (
                <Badge status="outline" className="text-xs">
                    {complaints.length} complaint{complaints.length !== 1 ? 's' : ''}
                </Badge>
            );
        },
    },
    {
        accessorKey: "created_at",
        header: "Created At",
        cell: ({ row }) => {
            const date = row.getValue("created_at") as string;
            return (
                <span className="text-sm text-muted-foreground">
                    {formatDate(date)}
                </span>
            );
        },
    },
    {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => {
            const isActive = row.getValue("is_active") as boolean;
            return (
                <Badge status={isActive ? "default" : "secondary"} className={isActive ? "dark:bg-emerald-950/60 dark:text-chart-5" : undefined}>
                    {isActive ? "Active" : "Inactive"}
                </Badge>
            );
        },
    },
    {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
            const category = row.original;
            // Modals are usually handled at the table level or via a separate state to avoid duplicate modals in DOM
            return (
                <div className="flex items-center gap-1">
                    <Button
                        variant="ghost"
                        size="icon"
                        title="View Details"
                    >
                        <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        title="Edit Category"
                        aria-label="Edit category"
                        onClick={() => onEdit(category)}
                    >
                        <Edit className="h-4 w-4" />
                    </Button>
                    <StatusToggleButton category={category} />
                    <DeleteButton category={category} />
                </div>
            );
        },
    },
];

// Status Toggle Button Component
const StatusToggleButton = ({ category }: { category: ComplaintCategory }) => {
    const [toggleStatus, { isLoading }] =
        useToggleComplaintCategoryStatusMutation();

    const handleToggle = async () => {
        try {
            await toggleStatus(category.category_id).unwrap();

            toast.success(
                `Category ${category.is_active ? "deactivated" : "activated"
                } successfully`
            );
        } catch (error: any) {
            toast.error(error?.data?.message || "Failed to toggle status");
        }
    };

    return (
        <Button
            variant="ghost"
            size="icon"
            onClick={handleToggle}
            disabled={isLoading}
            title={category.is_active ? "Deactivate" : "Activate"}
        >
            {category.is_active ? (
                <ToggleRight className="dark:text-green-300 h-4 w-4 text-green-500" />
            ) : (
                <ToggleLeft className="dark:text-muted-foreground h-4 w-4 text-gray-400" />
            )}
        </Button>
    );
};


// Delete Button Component
const DeleteButton = ({ category }: { category: ComplaintCategory }) => {
    const [deleteCategory, { isLoading }] =
        useDeleteComplaintCategoryMutation();

    const handleDelete = async () => {
        if (!confirm(`Are you sure you want to delete "${category.name}"?`)) {
            return;
        }

        try {
            const result = await deleteCategory(category.category_id).unwrap();

            if (result.data?.complaint_count && result.data.complaint_count > 0) {
                toast.warning(
                    `This category has ${result.data.complaint_count} associated complaint(s). Please deactivate instead.`
                );
            } else {
                toast.success("Category deleted successfully");
            }
        } catch (error: any) {
            toast.error(error?.data?.message || "Failed to delete category");
        }
    };

    return (
        <Button
            variant="ghost"
            size="icon"
            onClick={handleDelete}
            disabled={isLoading}
            title="Delete Category"
        >
            <Trash className="h-4 w-4 text-destructive" />
        </Button>
    );
};


export default function ComplaintCategoryTable() {
    // Pagination states
    const [pageIndex, setPageIndex] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [isModalOpen, setModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<ComplaintCategory | null>(null);

    // Filter states
    const [statusFilter, setStatusFilter] = useState("");
    const searchParams = useSearchParams();
    const searchQuery = searchParams.get("search") || "";

    // Reset page index when search changes
    useEffect(() => {
        setPageIndex(0);
    }, [searchQuery]);

    // Determine params for API
    let is_active_param: boolean | undefined = undefined;
    if (statusFilter === "active") is_active_param = true;
    if (statusFilter === "inactive") is_active_param = false;

    const {
        data: response,
        isLoading,
        isError,
        refetch,
    } = useGetComplaintCategoriesQuery({
        page: pageIndex + 1,
        limit: pageSize,
        is_active: is_active_param,
        search: searchQuery || undefined,
    });

    const categories = response?.data || [];
    const totalPages = response?.meta?.totalPages || 0;

    const handlePagination = (index: number, size: number) => {
        setPageIndex(index);
        setPageSize(size);
    };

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
            label: "New Category",
            icon: <Plus className="h-4 w-4" />,
            variant: "default",
            onClick: () => setModalOpen(true),
            permissions: ["COMPLAINT_CATEGORIES:CREATE"],
        },
    ];

    if (isLoading) {
        return <Loading01 />;
    }

    if (isError) {
        return (
            <div className="flex flex-col items-center justify-center h-64">
                <h3 className="text-lg font-semibold mb-2">Error Loading Categories</h3>
                <p className="text-muted-foreground mb-4">
                    Failed to load complaint categories. Please try again.
                </p>
                <Button onClick={() => refetch()} variant="outline">
                    Retry
                </Button>
            </div>
        );
    }

    return (
        <>
            <TableLayout
                title="Complaint Categories"
                description="Manage categories for organizing complaints"
                actions={actions}
                filters={filters}
                filterColumnsPerRow={2}
            >
                <DataTable
                    columns={getColumns(setEditingCategory)}
                    data={categories}
                    totalPageCount={totalPages}
                    handlePagination={handlePagination}
                    tablePageSize={pageSize}
                    currentIndex={pageIndex}
                />
            </TableLayout>

            <CreateComplaintCategoryModal
                isOpen={isModalOpen}
                onClose={() => setModalOpen(false)}
            />
            <EditCategoryModal category={editingCategory} onClose={() => setEditingCategory(null)} />
        </>
    );
}