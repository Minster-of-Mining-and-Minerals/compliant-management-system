export const formatStatus = (status: string = ""): string => {
    const normalized = status.toLowerCase().replace(/[-\s]/g, "_");
  
    if (normalized.includes("pending")) return "Pending";
    if (normalized.includes("in_progress") || normalized.includes("inprogress"))
      return "In Progress";
    if (normalized.includes("resolved")) return "Resolved";
    if (normalized.includes("closed")) return "Closed";
    if (normalized.includes("escalated")) return "Escalated";
    if (normalized.includes("completed")) return "Completed";
    if (normalized.includes("active")) return "Active";
    if (normalized.includes("accepted")) return "Accepted";
  
    // Additional fallback mappings for unknown BUT possible statuses:
    if (normalized.includes("open")) return "Open";
    if (normalized.includes("reopened")) return "Reopened";
    if (normalized.includes("failed")) return "Failed";
    if (normalized.includes("cancelled") || normalized.includes("canceled"))
      return "Cancelled";
  
    // Fallback for future unexpected values:
    return status
      .replace(/[_-]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };
  
/** One colour per complaint status, used everywhere a status badge is shown. */
export const getStatusBadgeClass = (status: string = ""): string => {
  const normalized = status.toLowerCase().replace(/[-\s]/g, "_");

  switch (normalized) {
    case "pending":
      return "dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-400/40 bg-amber-100 text-amber-800 border-amber-200";
    case "under_review":
      return "dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-400/40 bg-sky-100 text-sky-800 border-sky-200";
    case "assigned":
    case "accepted":
      return "dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-400/40 bg-purple-100 text-purple-800 border-purple-200";
    case "in_progress":
      return "dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-400/40 bg-blue-100 text-blue-800 border-blue-200";
    case "resolved":
    case "closed":
    case "completed":
      return "dark:bg-green-950/60 dark:text-green-300 dark:border-green-400/40 bg-green-100 text-green-800 border-green-200";
    case "rejected":
    case "failed":
    case "escalated":
      return "dark:bg-red-950/60 dark:text-red-300 dark:border-red-400/40 bg-red-100 text-red-800 border-red-200";
    default:
      return "dark:bg-muted dark:text-foreground dark:border-border bg-gray-100 text-gray-700 border-gray-200";
  }
};

/** Whole days since a date (0 for today). */
export const daysSince = (date?: string | Date | null): number => {
  if (!date) return 0;
  const diff = Date.now() - new Date(date).getTime();
  return Math.max(0, Math.floor(diff / 86_400_000));
};

/**
 * Badge colour for a complaint status. The Badge component only knows its own
 * status names, so complaint statuses it does not list (assigned, under_review,
 * closed) are mapped here instead of showing as uncoloured badges.
 */
export type ComplaintBadgeStatus = "pending" | "approved" | "in_progress" | "resolved" | "rejected" | "inactive";

export const complaintBadgeStatus = (status: string = ""): ComplaintBadgeStatus => {
  switch (status.toLowerCase()) {
    case "pending":
    case "under_review":
      return "pending";
    case "assigned":
      return "approved";
    case "in_progress":
      return "in_progress";
    case "resolved":
    case "closed":
      return "resolved";
    case "rejected":
      return "rejected";
    default:
      return "inactive";
  }
};
