"use client";
import { Suspense } from "react";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MessageSquareWarning, Star } from "lucide-react";
import { useGetComplaintOverviewQuery, useGetFeedbackOverviewQuery } from "@/redux/api/dashboardApi";
import ComplaintDashboard from "@/components/dashboard/ComplaintDashboard";
import FeedbackDashboard from "@/components/dashboard/FeedbackDashboard";
import { PERIOD_LABELS, useDashboardFilters } from "@/components/dashboard/useDashboardFilters";
import { DashboardSkeleton } from "@/components/dashboard/DashboardWidgets";

/* View switch (design A): a white box, the selected view in solid navy with a count */
const SWITCH_LIST =
  "grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-slate-300 bg-white p-1 shadow-sm dark:border-border dark:bg-card sm:inline-flex sm:w-auto";
const SWITCH_TRIGGER =
  "group h-11 gap-2 rounded-[9px] px-3 text-sm font-semibold text-slate-700 hover:text-slate-900 sm:h-[42px] sm:text-[15px] dark:text-muted-foreground dark:hover:text-foreground " +
  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-[0_1px_3px_rgba(7,58,85,0.35)] " +
  "dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground [&_svg]:h-[18px] [&_svg]:w-[18px]";

/** Small count bubble on a switch button; hidden until the number is known */
function SwitchCount({ value, label }: { value: number | undefined; label: string }) {
  if (value === undefined) return null;
  return (
    <span className="min-w-[22px] rounded-full bg-slate-200 px-1.5 text-center text-xs font-bold leading-[22px] text-slate-700 group-data-[state=active]:bg-white group-data-[state=active]:text-primary dark:bg-muted dark:text-foreground dark:group-data-[state=active]:bg-primary-foreground dark:group-data-[state=active]:text-primary">
      {value.toLocaleString()}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

function Dashboard() {
  // One set of filters (kept in the URL) drives every widget on the page
  const { filters, setFilters } = useDashboardFilters();

  // Counts on the switch. Same arguments as the dashboards below, so these reuse
  // their cached responses instead of sending extra requests.
  const { data: complaintData } = useGetComplaintOverviewQuery({
    period: filters.period,
    sector_id: filters.sectorId,
    category_id: filters.categoryId,
  });
  const { data: feedbackData } = useGetFeedbackOverviewQuery({ period: filters.period, sector_id: filters.sectorId });
  const openComplaints = complaintData && !complaintData.empty ? complaintData.kpis.open : undefined;
  const feedbackCount = feedbackData && !feedbackData.empty ? feedbackData.kpis.total : undefined;

  return (
    <main className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-primary">Dashboard</h1>
          <p className="dark:text-muted-foreground text-sm text-slate-500">{PERIOD_LABELS[filters.period]}</p>
        </div>
        <Tabs value={filters.tab} onValueChange={(v) => setFilters({ tab: v as "complaint" | "feedback" })}>
          <TabsList className={SWITCH_LIST}>
            <TabsTrigger value="complaint" className={SWITCH_TRIGGER}>
              <MessageSquareWarning className="hidden sm:block" aria-hidden="true" />
              Complaints
              <SwitchCount value={openComplaints} label="open" />
            </TabsTrigger>
            <TabsTrigger value="feedback" className={SWITCH_TRIGGER}>
              <Star className="hidden sm:block" aria-hidden="true" />
              Feedback
              <SwitchCount value={feedbackCount} label="this period" />
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {filters.tab === "feedback" ? (
        <FeedbackDashboard filters={filters} setFilters={setFilters} />
      ) : (
        <ComplaintDashboard filters={filters} setFilters={setFilters} />
      )}
    </main>
  );
}

export default function DashboardPage() {
  return (
    <PermissionGuard anyPermissions={["DASHBOARD:VIEW"]}>
      {/* useSearchParams needs a Suspense boundary */}
      <Suspense fallback={<DashboardSkeleton cards={5} />}>
        <Dashboard />
      </Suspense>
    </PermissionGuard>
  );
}
