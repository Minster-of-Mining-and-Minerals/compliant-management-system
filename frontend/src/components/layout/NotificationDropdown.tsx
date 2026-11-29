"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
    Bell,
    CheckCircle,
    AlertCircle,
    MessageSquare,
    CheckCheck,
    X,
    User,
    Shield,
    ChevronRight,
} from "lucide-react";
import { DropdownItem } from "../ui/DropdownItem";
import { useSession } from "next-auth/react";
import { Dropdown } from "../ui/Dropdown";

import {
  useGetMyNotificationsQuery,
  useMarkAsReadMutation,
  useMarkAllAsReadMutation,
} from "@/redux/api/notificationApi";
import { Notification } from "@/redux/types/notification";
import { formatRelativeTime } from "@/utils/date";

/* ================= CATEGORY MAP ================= */

const CATEGORY_MAP = {
  COMPLAINT: [
    "COMPLAINT_SUBMITTED",
    "COMPLAINT_ASSIGNED",
    "COMPLAINT_RESOLVED",
    "COMPLAINT_ASSIGNMENT_UPDATE",
    "SUBMISSION_SUCCESS",
  ],
  FEEDBACK: ["FEEDBACK_SUBMITTED"],
  SYSTEM: ["SYSTEM_ALERT"],
};

import { usePermissions } from "@/hooks/usePermissions";

/* ================= HELPERS ================= */

export const getNotificationIcon = (type: string) => {
  switch (true) {
    case CATEGORY_MAP.COMPLAINT.includes(type as any):
      switch (type) {
        case "COMPLAINT_ASSIGNED":
        case "COMPLAINT_SUBMITTED":
        case "SUBMISSION_SUCCESS":
          return <Bell className="h-5 w-5 text-blue-500 dark:text-blue-300" />;
        case "COMPLAINT_RESOLVED":
          return <CheckCircle className="h-5 w-5 text-green-500 dark:text-chart-5" />;
        case "COMPLAINT_ASSIGNMENT_UPDATE":
           return <AlertCircle className="h-5 w-5 text-orange-500 dark:text-orange-300" />;
        default:
          return <Bell className="h-5 w-5 text-gray-500 dark:text-muted-foreground" />;
      }

    case CATEGORY_MAP.FEEDBACK.includes(type as any):
      return <MessageSquare className="h-5 w-5 text-purple-500 dark:text-purple-300" />;

    case CATEGORY_MAP.SYSTEM.includes(type as any):
      return <Shield className="h-5 w-5 text-gray-700 dark:text-muted-foreground" />;

    default:
      return <Bell className="h-5 w-5 text-gray-400 dark:text-muted-foreground" />;
  }
};

const truncateText = (text: string, maxLength: number) =>
  text.length <= maxLength ? text : text.substring(0, maxLength) + "...";

/* ================= ITEM ================= */

const NotificationItem = ({
  notification,
  onClick,
}: {
  notification: Notification;
  onClick: (n: Notification) => void;
}) => (
  <DropdownItem
    onClick={(e: React.MouseEvent) => {
      e.stopPropagation();
      onClick(notification);
    }}
    className={`group relative flex gap-3 rounded-lg border p-3 hover:bg-gray-100 dark:border-border dark:hover:bg-muted ${
      !notification.is_read ? "bg-blue-50 dark:bg-primary/10" : "bg-white dark:bg-popover"
    }`}
  >
    <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 dark:bg-muted">
      {getNotificationIcon(notification.type)}
      {!notification.is_read && (
        <span className="absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-white bg-blue-500 dark:border-popover dark:bg-primary" />
      )}
    </div>

    <div className="flex-1 overflow-hidden">
      <div className="flex items-start justify-between">
        <span className="truncate text-sm font-semibold text-gray-900 dark:text-foreground">{notification.title}</span>
      </div>
      <p className="mt-0.5 line-clamp-2 text-xs text-gray-600 dark:text-muted-foreground">
        {notification.message}
      </p>
      <span className="mt-1 block text-[10px] text-gray-400 dark:text-muted-foreground/75">
        {formatRelativeTime(notification.created_at)}
      </span>
    </div>
  </DropdownItem>
);

/* ================= DROPDOWN ================= */

// "dark" = trigger styled for the navy admin top bar
export default function NotificationDropdown({ variant = "light" }: { variant?: "light" | "dark" } = {}) {
  const { data: session } = useSession();
  const router = useRouter();
  const { can } = usePermissions();

  const [isOpen, setIsOpen] = useState(false);

  // Queries & Mutations
  const { data: notifications = [], isLoading } = useGetMyNotificationsQuery(undefined, {
    skip: !session,
    pollingInterval: 30000, // Poll every 30 seconds
  });
  const [markAsRead] = useMarkAsReadMutation();
  const [markAllAsRead] = useMarkAllAsReadMutation();

  /* ================= HANDLERS ================= */

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.is_read) {
      await markAsRead(notification.notification_id).unwrap();
    }

    // Navigation logic based on entity and permissions
    if (notification.related_entity_type === "complaint" && notification.related_entity_id) {
      const baseUrl = can("COMPLAINT:READ_ALL") ? "/compliants" : "/my-complaints";
      router.push(`${baseUrl}/${notification.related_entity_id}`);
    } else if (notification.related_entity_type === "feedback") {
      router.push("/feedbacks");
    }
    
    setIsOpen(false);
  };

  const handleMarkAllAsRead = async () => {
    try {
      await markAllAsRead().unwrap();
    } catch (err) {
      console.error("Failed to mark all as read:", err);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  if (!session) return null;

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notifications"
        className={
          variant === "dark"
            ? "relative h-10 w-10 rounded-lg border border-white/25 flex items-center justify-center bg-transparent hover:bg-white/10 transition-all active:scale-95"
            : "relative h-10 w-10 rounded-full border border-gray-200 flex items-center justify-center bg-white hover:bg-gray-50 transition-all shadow-sm active:scale-95"
        }
      >
        {unreadCount > 0 && (
          <span className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 text-[10px] font-bold bg-red-500 text-white rounded-full flex items-center justify-center shadow-sm border ${variant === "dark" ? "border-primary" : "border-white"}`}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
        <Bell className={`w-5 h-5 ${variant === "dark" ? "text-white" : "text-gray-500"}`} />
      </button>

      <Dropdown
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        className="absolute right-0 z-[100] mt-3 w-[360px] overflow-hidden rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl animate-in fade-in zoom-in duration-200 dark:border-border dark:bg-popover dark:text-popover-foreground"
      >
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/50 p-4 dark:border-border dark:bg-muted/40">
          <h5 className="font-bold text-gray-900 dark:text-foreground">Notifications</h5>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="flex items-center gap-1 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-primary dark:hover:text-primary/80"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all as read
            </button>
          )}
        </div>

        <div className="custom-scrollbar flex max-h-[400px] flex-col overflow-y-auto bg-white dark:bg-popover">
          {isLoading ? (
            <div className="flex flex-col items-center gap-3 py-12 text-gray-400 dark:text-muted-foreground">
               <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent"></div>
               <span className="text-sm">Fetching alerts...</span>
            </div>
          ) : notifications.length > 0 ? (
            <div className="divide-y divide-gray-50 dark:divide-border">
              {notifications.slice(0, 10).map((notification) => (
                <NotificationItem
                  key={notification.notification_id}
                  notification={notification}
                  onClick={handleNotificationClick}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-gray-400 dark:text-muted-foreground">
              <Bell className="h-8 w-8 opacity-20" />
              <span>No notifications for now</span>
            </div>
          )}
        </div>

        <button
          onClick={() => {
            setIsOpen(false);
            router.push("/notifications");
          }}
          className="flex w-full items-center justify-center gap-2 border-t border-gray-100 p-4 text-center text-sm font-semibold text-gray-700 transition-all hover:bg-gray-50 hover:text-blue-600 dark:border-border dark:text-foreground dark:hover:bg-muted dark:hover:text-primary"
        >
          View all notifications
          <ChevronRight className="h-4 w-4" />
        </button>
      </Dropdown>
    </div>
  );
}
