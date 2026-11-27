"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useGetMySurveysQuery } from "@/redux/api/surveyApi";
import CompletedFormCard from "../components/inbox/CompletedFormCard";
import MyFormsEmptyState from "../components/inbox/MyFormsEmptyState";
import MyFormsErrorState from "../components/inbox/MyFormsErrorState";
import MyFormsHeader from "../components/inbox/MyFormsHeader";
import MyFormsLoadingSkeleton from "../components/inbox/MyFormsLoadingSkeleton";
import MyFormsSearchFilters, { type InboxSort } from "../components/inbox/MyFormsSearchFilters";
import MyFormsStatusTabs, { type InboxStatusTab } from "../components/inbox/MyFormsStatusTabs";
import MyFormsSummaryCards from "../components/inbox/MyFormsSummaryCards";
import StaffFormCard from "../components/inbox/StaffFormCard";
import { isClosingSoon, isSurveyType } from "../components/inbox/inboxHelpers";

export default function MySurveysPage() {
  const tSec = useTranslations("MyForms.sections");
  const { data: rounds = [], isLoading, isError, refetch } = useGetMySurveysQuery();

  const [statusTab, setStatusTab] = useState<InboxStatusTab>("all");
  const [search, setSearch] = useState("");
  const [formType, setFormType] = useState("all");
  const [deadlineFilter, setDeadlineFilter] = useState("all");
  const [sort, setSort] = useState<InboxSort>("deadline");
  const [completedExpanded, setCompletedExpanded] = useState(true);

  const counts = useMemo<Record<InboxStatusTab, number>>(() => {
    const completed = rounds.filter((r) => r.has_responded).length;
    return {
      all: rounds.length,
      pending: rounds.length - completed,
      completed,
    };
  }, [rounds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rounds.filter((r) => {
      if (statusTab === "pending" && r.has_responded) return false;
      if (statusTab === "completed" && !r.has_responded) return false;
      if (formType === "survey" && !isSurveyType(r)) return false;
      if (formType === "form" && isSurveyType(r)) return false;
      if (deadlineFilter === "soon" && !isClosingSoon(r)) return false;
      if (deadlineFilter === "dated" && !r.closes_at) return false;
      if (q) {
        const hay = `${r.survey.title} ${r.survey.title_am ?? ""} ${r.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "alpha") return a.survey.title.localeCompare(b.survey.title);
      if (sort === "newest") {
        const oa = a.opens_at ? new Date(a.opens_at).getTime() : 0;
        const ob = b.opens_at ? new Date(b.opens_at).getTime() : 0;
        return ob - oa;
      }
      // Default: nearest deadline first (items without deadline go last)
      const ca = a.closes_at ? new Date(a.closes_at).getTime() : Number.MAX_SAFE_INTEGER;
      const cb = b.closes_at ? new Date(b.closes_at).getTime() : Number.MAX_SAFE_INTEGER;
      return ca - cb;
    });
  }, [rounds, statusTab, formType, deadlineFilter, search, sort]);

  const pendingList = filtered.filter((r) => !r.has_responded);
  const completedList = filtered.filter((r) => r.has_responded);

  const hasActiveFilters = Boolean(search.trim() || formType !== "all" || deadlineFilter !== "all");
  const clearFilters = () => {
    setSearch("");
    setFormType("all");
    setDeadlineFilter("all");
    setStatusTab("all");
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6 lg:p-8">
      <MyFormsHeader />

      {isLoading && <MyFormsLoadingSkeleton />}

      {isError && <MyFormsErrorState onRetry={() => refetch()} />}

      {!isLoading && !isError && (
        <>
          <MyFormsSummaryCards
            available={counts.all}
            pending={counts.pending}
            completed={counts.completed}
          />

          {rounds.length === 0 ? (
            <MyFormsEmptyState kind="no_available" />
          ) : (
            <>
              <MyFormsStatusTabs
                activeTab={statusTab}
                onChange={setStatusTab}
                counts={counts}
              />

              <MyFormsSearchFilters
                search={search}
                onSearchChange={setSearch}
                formType={formType}
                onFormTypeChange={setFormType}
                deadlineFilter={deadlineFilter}
                onDeadlineFilterChange={setDeadlineFilter}
                sort={sort}
                onSortChange={setSort}
              />

              {filtered.length === 0 ? (
                statusTab === "completed" && !hasActiveFilters ? (
                  <MyFormsEmptyState kind="no_completed" />
                ) : statusTab === "pending" && !hasActiveFilters ? (
                  <MyFormsEmptyState kind="all_completed" />
                ) : (
                  <MyFormsEmptyState kind="no_matches" onClearFilters={clearFilters} />
                )
              ) : (
                <div className="flex flex-col gap-6">
                  {/* Pending Forms Section (highest priority) */}
                  {statusTab !== "completed" && (
                    <section className="flex flex-col gap-3">
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {tSec("pendingTitle")} ({pendingList.length})
                      </h2>
                      {pendingList.length === 0 ? (
                        <MyFormsEmptyState kind="all_completed" />
                      ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {pendingList.map((round) => (
                            <StaffFormCard key={round.round_id} round={round} />
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Completed Forms Section (compact, collapsible) */}
                  {statusTab !== "pending" && completedList.length > 0 && (
                    <section className="flex flex-col gap-3">
                      <button
                        type="button"
                        onClick={() => setCompletedExpanded((e) => !e)}
                        className="flex items-center gap-2 self-start text-left"
                      >
                        {completedExpanded ? (
                          <ChevronDown className="dark:text-muted-foreground h-4 w-4 text-slate-500" />
                        ) : (
                          <ChevronRight className="dark:text-muted-foreground h-4 w-4 text-slate-500" />
                        )}
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                          {tSec("completedTitle")} ({completedList.length})
                        </h2>
                      </button>

                      {completedExpanded && (
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {completedList.map((round) => (
                            <CompletedFormCard key={round.round_id} round={round} />
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
