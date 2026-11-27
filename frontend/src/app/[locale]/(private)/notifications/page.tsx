"use client";

import React, { useMemo, useState } from "react";
import { Bell, AlertCircle, MessageSquare, Shield, CheckCheck, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
    useGetMyNotificationsQuery,
    useMarkAsReadMutation,
    useMarkAllAsReadMutation,
} from "@/redux/api/notificationApi";
import { Notification } from "@/redux/types/notification";
import { compareUtcDates, formatDateLabel, formatTime } from "@/utils/date";
import { usePermissions } from "@/hooks/usePermissions";

/* =========================
   CATEGORY CONFIG
========================= */

const CATEGORY_MAP = {
    COMPLAINT: [
        "COMPLAINT_SUBMITTED",
        "COMPLAINT_ASSIGNED",
        "COMPLAINT_RESOLVED",
        "COMPLAINT_ASSIGNMENT_UPDATE",
        "SUBMISSION_SUCCESS",
    ],
    FEEDBACK: ["FEEDBACK_SUBMITTED"],
    SYSTEM: ["SYSTEM_ALERT", "BROADCAST_MESSAGE"],
} as const;

type Category = keyof typeof CATEGORY_MAP;
type StatusFilter = "ALL" | "UNREAD" | "READ";

const CATEGORIES: { key: Category; label: string; icon: React.ElementType }[] = [
    { key: "COMPLAINT", label: "Complaints", icon: AlertCircle },
    { key: "FEEDBACK", label: "Feedback", icon: MessageSquare },
    { key: "SYSTEM", label: "System", icon: Shield },
];

const STATUS_OPTIONS: { key: StatusFilter; label: string }[] = [
    { key: "ALL", label: "All" },
    { key: "UNREAD", label: "Unread" },
    { key: "READ", label: "Read" },
];

/* =========================
   HELPERS
========================= */

const matchesCategory = (category: Category, type: string): boolean =>
    (CATEGORY_MAP[category] as readonly string[]).includes(type);

const getCategory = (type: string): Category =>
    CATEGORIES.find((c) => matchesCategory(c.key, type))?.key ?? "SYSTEM";

const typeLabel = (type: string) =>
    type.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

/** Highlights the complaint ticket code inside the message text. */
const renderMessage = (n: Notification) => {
    const code = n.complaint?.ticketing_code;
    if (!code || !n.message.includes(code)) return n.message;
    const parts = n.message.split(code);
    return parts.map((part, i) => (
        <React.Fragment key={i}>
            {part}
            {i < parts.length - 1 && (
                <span className="mx-0.5 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary">
                    {code}
                </span>
            )}
        </React.Fragment>
    ));
};

/* =========================
   COMPONENT
========================= */
const Notifications = () => {
    const router = useRouter();
    const { can } = usePermissions();

    const [activeCategory, setActiveCategory] = useState<Category>("COMPLAINT");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

    const { data: notifications = [], isLoading } = useGetMyNotificationsQuery(undefined, {
        pollingInterval: 60000, // Refresh every minute
    });
    const [markAsRead] = useMarkAsReadMutation();
    const [markAllAsRead, { isLoading: isMarkingAll }] = useMarkAllAsReadMutation();

    const unreadByCategory = useMemo(() => {
        const counts: Record<Category, number> = { COMPLAINT: 0, FEEDBACK: 0, SYSTEM: 0 };
        notifications.forEach((n) => {
            if (!n.is_read) counts[getCategory(n.type)] += 1;
        });
        return counts;
    }, [notifications]);

    const totalUnread = unreadByCategory.COMPLAINT + unreadByCategory.FEEDBACK + unreadByCategory.SYSTEM;

    /* =========================
       HANDLERS
    ========================= */
    const handleMarkAllAsRead = async () => {
        try {
            await markAllAsRead().unwrap();
        } catch (err) {
            console.error("Failed to mark all as read:", err);
        }
    };

    const handleNotificationClick = async (notification: Notification) => {
        if (!notification.is_read) {
            // Don't block navigation if marking as read fails
            markAsRead(notification.notification_id).unwrap().catch((err) =>
                console.error("Failed to mark as read:", err)
            );
        }

        if (notification.related_entity_type === "complaint" && notification.related_entity_id) {
            const baseUrl = can("COMPLAINT:READ_ALL") ? "/compliants" : "/my-complaints";
            router.push(`${baseUrl}/${notification.related_entity_id}`);
        } else if (notification.related_entity_type === "feedback") {
            router.push("/feedbacks");
        }
    };

    const filteredNotifications = useMemo(() => {
        return notifications
            .filter((n) => {
                const statusMatch =
                    statusFilter === "ALL" ||
                    (statusFilter === "UNREAD" && !n.is_read) ||
                    (statusFilter === "READ" && n.is_read);
                return matchesCategory(activeCategory, n.type) && statusMatch;
            })
            .sort((a, b) => compareUtcDates(b.created_at, a.created_at));
    }, [notifications, activeCategory, statusFilter]);

    const ActiveIcon = CATEGORIES.find((c) => c.key === activeCategory)!.icon;

    return (
        <div className="mx-auto w-full max-w-5xl space-y-5">
            {/* Page header */}
            <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-golden-bright">
                    <Bell className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <h1 className="text-xl font-bold text-primary sm:text-2xl">Notifications</h1>
                    <p className="dark:text-muted-foreground text-sm text-slate-500">
                        {totalUnread > 0
                            ? `You have ${totalUnread} unread notification${totalUnread === 1 ? "" : "s"}`
                            : "You're all caught up"}
                    </p>
                </div>
                <Button
                    onClick={handleMarkAllAsRead}
                    disabled={totalUnread === 0 || isMarkingAll}
                    className="gap-2"
                >
                    <CheckCheck className="h-4 w-4" />
                    Mark all as read
                </Button>
            </div>

            <div className="dark:border-border dark:bg-card overflow-hidden rounded-xl border border-slate-200 bg-white">
                {/* Toolbar: category tabs + status filter */}
                <div className="dark:border-border flex flex-col gap-3 border-b border-slate-200 px-4 pt-3 sm:flex-row sm:items-end sm:justify-between sm:px-6">
                    <div className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {CATEGORIES.map(({ key, label, icon: Icon }) => {
                            const active = activeCategory === key;
                            const count = unreadByCategory[key];
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setActiveCategory(key)}
                                    className={clsx(
                                        "flex shrink-0 items-center gap-2 border-b-[3px] px-3 pb-3 pt-1 text-sm font-semibold transition-colors",
                                        active
                                            ? "border-golden-bright text-primary"
                                            : "dark:text-muted-foreground border-transparent text-slate-500 hover:text-primary"
                                    )}
                                >
                                    <Icon className="h-4 w-4" />
                                    {label}
                                    {count > 0 && (
                                        <span
                                            className={clsx(
                                                "min-w-[1.25rem] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none",
                                                active ? "bg-primary text-primary-foreground" : "dark:bg-muted dark:text-muted-foreground bg-slate-100 text-slate-600"
                                            )}
                                        >
                                            {count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    <div className="dark:bg-muted mb-3 inline-flex self-start rounded-lg bg-slate-100 p-1 sm:self-auto">
                        {STATUS_OPTIONS.map(({ key, label }) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setStatusFilter(key)}
                                className={clsx(
                                    "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                                    statusFilter === key
                                        ? "dark:bg-card bg-white text-primary shadow-sm"
                                        : "dark:text-muted-foreground text-slate-500 hover:text-primary"
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* List */}
                <div className="min-h-[calc(100vh-18rem)]">
                    {isLoading ? (
                        <div className="dark:text-muted-foreground flex flex-col items-center gap-3 py-24 text-slate-400">
                            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                            <p className="text-sm font-medium">Loading your notifications...</p>
                        </div>
                    ) : filteredNotifications.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 py-24 text-center">
                            <div className="dark:bg-muted rounded-full bg-slate-100 p-5">
                                <ActiveIcon className="h-9 w-9 text-slate-300" />
                            </div>
                            <p className="dark:text-muted-foreground font-semibold text-slate-600">No notifications here</p>
                            <p className="dark:text-muted-foreground text-sm text-slate-400">We'll let you know when something happens.</p>
                        </div>
                    ) : (
                        filteredNotifications.map((n, index) => {
                            const currentDate = formatDateLabel(n.created_at);
                            const prevDate =
                                index > 0 ? formatDateLabel(filteredNotifications[index - 1].created_at) : null;
                            const Icon = CATEGORIES.find((c) => c.key === getCategory(n.type))!.icon;

                            return (
                                <React.Fragment key={n.notification_id}>
                                    {currentDate !== prevDate && (
                                        <div className="dark:border-border dark:bg-muted dark:text-muted-foreground border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:px-6">
                                            {currentDate}
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => handleNotificationClick(n)}
                                        className={clsx(
                                            "dark:border-border group relative flex w-full gap-4 border-b border-slate-100 px-4 py-4 text-left transition-colors last:border-b-0 sm:px-6",
                                            n.is_read ? "dark:bg-card dark:hover:bg-accent bg-white hover:bg-slate-50" : "bg-primary/[0.04] hover:bg-primary/[0.07]"
                                        )}
                                    >
                                        {!n.is_read && (
                                            <span className="absolute inset-y-0 left-0 w-[3px] bg-golden-bright" />
                                        )}

                                        <div
                                            className={clsx(
                                                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                                                n.is_read ? "dark:bg-muted dark:text-muted-foreground bg-slate-100 text-slate-400" : "bg-primary text-primary-foreground"
                                            )}
                                        >
                                            <Icon className="h-[18px] w-[18px]" />
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start gap-3">
                                                <h3
                                                    className={clsx(
                                                        "flex-1 text-sm sm:text-[15px]",
                                                        n.is_read ? "dark:text-muted-foreground font-medium text-slate-600" : "dark:text-foreground font-bold text-slate-900"
                                                    )}
                                                >
                                                    {n.title}
                                                </h3>
                                                <span className="dark:text-muted-foreground shrink-0 whitespace-nowrap text-xs text-slate-400">
                                                    {formatTime(n.created_at)}
                                                </span>
                                            </div>

                                            <p
                                                className={clsx(
                                                    "mt-1 text-sm leading-relaxed",
                                                    n.is_read ? "dark:text-muted-foreground text-slate-500" : "dark:text-foreground text-slate-700"
                                                )}
                                            >
                                                {renderMessage(n)}
                                            </p>

                                            <div className="mt-2 flex items-center gap-2">
                                                <span className="dark:bg-muted dark:text-muted-foreground rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                                    {typeLabel(n.type)}
                                                </span>
                                                {!n.is_read && (
                                                    <span className="dark:text-golden-bright flex items-center gap-1 text-[11px] font-semibold text-golden-deep">
                                                        <span className="h-1.5 w-1.5 rounded-full bg-golden-deep dark:bg-primary" />
                                                        New
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <ChevronRight className="mt-2.5 h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                                    </button>
                                </React.Fragment>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default Notifications;
