import React, { useCallback } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ActionButton, PageLayoutProps } from "@/types/tableLayout";
import { FilterPopover } from "./FilterDrawer";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Select,
  SelectItem,
  SelectContent,
  SelectValue,
  SelectTrigger,
} from "@/components/ui/select";
import { usePermissions } from "@/hooks/usePermissions";

export const TableLayout: React.FC<PageLayoutProps> = ({
  title,
  description,
  actions = [],
  filters = [],
  sideActions = [],
  children,
  filterColumnsPerRow = 1,
  showToggleHierarchyNode,
  toggleHierarchyNode,
  setToggleHierarchyNode,
}) => {
  const { canAny } = usePermissions();
  // Get URL state for search
  const searchParams = useSearchParams();
  const router = useRouter();

  const searchQuery = searchParams.get("search") || "";

  const [localSearch, setLocalSearch] = React.useState(searchQuery);

  React.useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== searchQuery) {
        const params = new URLSearchParams(searchParams.toString());
        params.set("search", localSearch);
        params.set("page", "1");
        router.push(`${window.location.pathname}?${params.toString()}`);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [localSearch, searchQuery, searchParams, router]);

  const handleSearchChange = (value: string) => {
    setLocalSearch(value);
  };

  const filteredActions = actions.filter((action) => {
    if (!action.permissions || action.permissions.length === 0) {
      return true; // no permission required
    }
    return canAny(action.permissions as any);
  });

  // Phone layout (option A): every control gets a full-width row. Outline
  // actions (Export…) share a row with Filters; main actions (Create…) get
  // their own full-width row. From the sm breakpoint up it is one wrapping row.
  const isSecondary = (action: ActionButton) =>
    action.variant === "outline" || action.variant === "secondary" || action.variant === "ghost";
  const secondaryActions = filteredActions.filter(isSecondary);
  const primaryActions = filteredActions.filter((action) => !isSecondary(action));
  const secondaryCount = secondaryActions.length + (filters.length > 0 ? 1 : 0);

  const renderAction = (action: ActionButton, index: number) => (
    <Button
      key={index}
      variant={action.variant || "default"}
      size={action.size || "default"}
      onClick={action.onClick}
      disabled={action.disabled || action.loading}
      className="h-11 sm:h-9 w-full sm:w-auto flex items-center justify-center gap-2"
    >
      {action.loading ? (
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        action.icon && <span className="h-4 w-4">{action.icon}</span>
      )}
      <span>{action.label}</span>
    </Button>
  );

  return (
    <div className=" dark:bg-card p-3 sm:p-6 border rounded-lg w-full bg-white shadow">
      <div className="space-y-4 sm:space-y-6 w-full">
        {/* Page Header */}
        <div className="flex flex-col w-full lg:flex-row lg:items-center lg:justify-between gap-3 lg:gap-4">
          {/* Left side - Title and Description */}
          {title && description && (
            <div>
              {title && (
                <h1 className="text-xl font-semibold text-primary/90 dark:text-foreground">
                  {title}
                </h1>
              )}
              {description && (
                <p className="dark:text-muted-foreground text-gray-500 text-base">{description}</p>
              )}
            </div>
          )}
          {/* Switches such as Internal / External: equal columns on a phone */}
          {sideActions && sideActions.length > 0 && (
            <div
              className="grid gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3"
              style={{ gridTemplateColumns: `repeat(${sideActions.length}, minmax(0, 1fr))` }}
            >
              {sideActions.map((action: ActionButton, index: number) => (
                <Button
                  key={index}
                  variant={action.variant || "default"}
                  size={action.size || "default"}
                  onClick={action.onClick}
                  disabled={action.disabled || action.loading}
                  aria-pressed={action.variant === "default" || action.variant === undefined}
                  className="h-11 sm:h-9 min-w-0 flex items-center justify-center gap-2"
                >
                  {action.icon && (
                    <span className="hidden sm:inline h-4 w-4">{action.icon}</span>
                  )}
                  <span className="truncate">{action.label}</span>
                </Button>
              ))}
            </div>
          )}
          {/* Search, Filters and actions */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {/* Search */}
            <div className="relative w-full sm:w-64">
              <Search className="dark:text-muted-foreground absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search..."
                aria-label="Search"
                value={localSearch}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10 w-full h-11 sm:h-9 text-base sm:text-sm"
              />
            </div>
            {showToggleHierarchyNode && (
              <Select
                value={toggleHierarchyNode ? "hierarchy" : "list"}
                onValueChange={(value: string) =>
                  setToggleHierarchyNode?.(value === "hierarchy" ? true : false)
                }
              >
                <SelectTrigger className="dark:bg-card dark:text-foreground dark:border-border w-full sm:w-40 h-11 sm:h-9 bg-white text-gray-700 border-gray-300 focus:ring-0">
                  <SelectValue placeholder="Hierarchy View" />
                </SelectTrigger>
                <SelectContent className="dark:bg-card bg-white">
                  <SelectItem
                    value="list"
                    className="dark:text-foreground dark:hover:bg-accent text-gray-700 hover:bg-gray-200"
                  >
                    List View
                  </SelectItem>
                  <SelectItem
                    value="hierarchy"
                    className="dark:text-foreground dark:hover:bg-accent text-gray-700 hover:bg-gray-200"
                  >
                    Hierarchy View
                  </SelectItem>
                </SelectContent>
              </Select>
            )}
            {/* Filters + outline actions: side by side on a phone */}
            {secondaryCount > 0 && (
              <div
                className="grid gap-2 sm:flex sm:items-center sm:gap-3"
                style={{ gridTemplateColumns: `repeat(${Math.min(secondaryCount, 2)}, minmax(0, 1fr))` }}
              >
                {filters.length > 0 && (
                  <FilterPopover
                    filters={filters}
                    columnsPerRow={filterColumnsPerRow}
                  />
                )}
                {secondaryActions.map(renderAction)}
              </div>
            )}

            {/* Main actions (Create…): full width on a phone */}
            {primaryActions.length > 0 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                {primaryActions.map(renderAction)}
              </div>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div className="dark:bg-card bg-white">{children}</div>
      </div>
    </div>
  );
};
