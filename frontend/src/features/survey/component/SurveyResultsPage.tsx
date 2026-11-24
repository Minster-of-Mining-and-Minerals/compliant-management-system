"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowDown, ArrowUp, Download, Lock, Printer, Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useBreadcrumbTitleEffect } from "@/hooks/useBreadcrumbTitleEffect";
import { useGetSurveyResultsQuery, useGetSurveyTextAnswersQuery, useListSurveysQuery } from "@/redux/api/surveyApi";
import type { Bilingual, ResultGroup } from "@/redux/types/survey";
import { downloadSurveyExport } from "../downloadSurveyExport";
import { useDepartmentOptions } from "../useDepartmentOptions";

/**
 * Diverging 1–5 scale: dissatisfied (orange) → neutral (grey) → satisfied (navy blue).
 * Validated for colour-blind separation (dataviz validate_palette.js: CVD ΔE ≥ 19,
 * normal-vision ΔE ≥ 22). Light segments get dark text; every segment also has
 * a % label and a tooltip, and a table view is available.
 */
const SCALE_COLORS = ["#A3420A", "#F0883A", "#D3D7DC", "#3E86C6", "#173F63"];
const SCALE_INK = ["#FFFFFF", "#0F172A", "#0F172A", "#FFFFFF", "#FFFFFF"];

const en = (b: Bilingual | null | undefined) => (b ? b.en || b.am : "");
const NONE = "__none__";

function Change({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="text-slate-400">—</span>;
  if (value === 0) return <span className="text-slate-600">±0</span>;
  const up = value > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 font-semibold ${up ? "text-green-800" : "text-orange-800"}`}>
      {up ? <ArrowUp aria-hidden className="h-3.5 w-3.5" /> : <ArrowDown aria-hidden className="h-3.5 w-3.5" />}
      {up ? "+" : ""}
      {value} pts
    </span>
  );
}

function HiddenGroup({ group }: { group: ResultGroup }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
      <Lock aria-hidden className="h-3.5 w-3.5" />
      {group.hiddenReason === "small_group" ? "Hidden — fewer than 5 responses" : "Hidden — protects another small group"}
    </span>
  );
}

function BarRow({ label, sub, group }: { label: string; sub?: string; group: ResultGroup }) {
  return (
    <div className="flex flex-col gap-1.5" data-print-keep>
      <div className="flex justify-between gap-3 text-sm">
        <span className="font-medium text-slate-900">{label}{sub && <span className="block text-xs font-normal text-slate-500">{sub}</span>}</span>
        {!group.hidden && <span className="shrink-0 text-slate-600">{group.index}% · n = {group.n}</span>}
      </div>
      {group.hidden ? (
        <div className="flex h-6 items-center rounded-md border border-dashed border-slate-400 px-2.5"><HiddenGroup group={group} /></div>
      ) : (
        <div className="h-6 rounded bg-slate-100" title={`${label}: ${group.index}% satisfied (${group.n} responses)`}>
          <div className="h-6 rounded-r bg-[#1B4A72]" style={{ width: `${group.index ?? 0}%` }} />
        </div>
      )}
    </div>
  );
}

export default function SurveyResultsPage({ roundId }: { roundId: string }) {
  const { data: surveys = [] } = useListSurveysQuery();
  const { options: departmentOptions } = useDepartmentOptions();

  const [compare, setCompare] = useState("");
  const [department, setDepartment] = useState("");
  const [groupBy, setGroupBy] = useState("gender");
  const [showTable, setShowTable] = useState(false);
  const [question, setQuestion] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading, isFetching, isError, refetch } = useGetSurveyResultsQuery({ roundId, groupBy, department, compare });

  // Default compare round = the previous round of the same survey
  const survey = surveys.find((s) => s.rounds.some((r) => r.round_id === roundId));
  const otherRounds = survey?.rounds.filter((r) => r.round_id !== roundId) ?? [];

  useBreadcrumbTitleEffect(data ? `${data.survey.title} · ${data.round.name}` : undefined, roundId);

  // Debounced search for written answers
  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [searchInput]);

  const textQuestion = question || data?.questions.text[0]?.key || "";
  const { data: answers, isFetching: answersLoading } = useGetSurveyTextAnswersQuery(
    { roundId, question: textQuestion, search, department, page },
    { skip: !textQuestion || !data || data.suppressed },
  );

  const exportExcel = async () => {
    setExporting(true);
    try {
      await downloadSurveyExport(roundId, { department });
    } catch {
      toast.error("Could not create the Excel file");
    } finally {
      setExporting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6" aria-hidden>
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6">
          <span className="font-semibold">The results could not be loaded.</span>
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => refetch()}>Try again</Button>
            <Link href="/survey-admin" className="inline-flex h-10 items-center rounded-md border border-slate-300 px-4 text-sm">Back to surveys</Link>
          </div>
        </div>
      </div>
    );
  }

  const isExternal = data.survey.audience === "external";
  const levels = Object.keys(data.scale.labels);
  const scored = data.statements.filter((s) => s.average !== null);
  const lowest = scored.length ? scored.reduce((a, b) => ((b.average ?? 9) < (a.average ?? 9) ? b : a)) : null;
  const channelText = Object.entries(data.channels)
    .map(([c, n]) => `${n} via ${c === "qr" ? "QR posters" : c === "web" ? "website" : c === "staff" ? "staff portal" : c}`)
    .join(" · ");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6" aria-busy={isFetching}>
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-slate-500" data-print-hide><Link href="/survey-admin" className="hover:underline">Satisfaction surveys</Link> › Results</span>
          <h1 className="text-2xl font-bold text-slate-900">{data.survey.title} · {data.round.name}</h1>
          {data.survey.title_am && <span lang="am" className="text-sm text-slate-600">{data.survey.title_am}</span>}
        </div>
        <div className="flex gap-2" data-print-hide>
          <Button type="button" variant="outline" onClick={exportExcel} disabled={exporting}>
            <Download aria-hidden className="h-4 w-4" /> {exporting ? "Exporting..." : "Excel"}
          </Button>
          <Button type="button" variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden className="h-4 w-4" /> Print / PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-3" data-print-hide>
        <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs font-semibold text-slate-600">
          Compare with
          <Select value={compare || NONE} onValueChange={(v) => setCompare(v === NONE ? "" : v)}>
            <SelectTrigger className="h-10 bg-white text-sm font-normal text-slate-900"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No comparison</SelectItem>
              {otherRounds.map((r) => <SelectItem key={r.round_id} value={r.round_id}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        {isExternal && (
          <label className="flex min-w-56 flex-[2] flex-col gap-1 text-xs font-semibold text-slate-600">
            Department
            <Select value={department || NONE} onValueChange={(v) => { setDepartment(v === NONE ? "" : v); setPage(1); }}>
              <SelectTrigger className="h-10 bg-white text-sm font-normal text-slate-900"><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value={NONE}>All departments</SelectItem>
                {departmentOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
        )}
      </div>

      {data.compare_round && <p className="text-sm text-slate-600">Changes are compared with <strong>{data.compare_round.name}</strong>, in percentage points of the satisfaction index.</p>}

      {data.suppressed ? (
        <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-amber-900">Not enough responses to show results</span>
            <span className="text-sm text-amber-900/80">
              {data.responseCount} {data.responseCount === 1 ? "response" : "responses"} so far. Results appear once at least {data.minGroupSize} people have answered, so that no one can be identified.
            </span>
          </div>
        </div>
      ) : (
        <>
          {/* KPI tiles */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-4" data-print-keep>
              <span className="text-sm text-slate-600">Overall satisfaction index</span>
              <span className="text-3xl font-bold text-slate-900">{data.overall?.index ?? "—"}%</span>
              <span className="text-xs text-slate-500">{isExternal ? "Share who answered 4 or 5 on “overall satisfaction”" : "Average of the statements' satisfaction"}</span>
              {data.compare_round && <span className="text-sm"><Change value={data.overall?.change} /> vs {data.compare_round.name}</span>}
            </div>
            <div className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-4" data-print-keep>
              <span className="text-sm text-slate-600">Average score</span>
              <span className="text-3xl font-bold text-slate-900">{data.overall?.average ?? "—"} <span className="text-lg font-medium text-slate-500">/ 5</span></span>
              <span className="text-xs text-slate-500">Across {data.statements.length} statements</span>
            </div>
            <div className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-4" data-print-keep>
              <span className="text-sm text-slate-600">Responses</span>
              <span className="text-3xl font-bold text-slate-900">{data.responseCount}</span>
              <span className="text-xs text-slate-500">{channelText}</span>
            </div>
            <div className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-4" data-print-keep>
              <span className="text-sm text-slate-600">Needs most attention</span>
              <span className="text-lg font-bold leading-snug text-slate-900">{lowest ? en(lowest.short ?? lowest.label) : "—"}</span>
              {lowest && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-orange-800">
                  <AlertTriangle aria-hidden className="h-4 w-4" /> Average {lowest.average} / 5
                </span>
              )}
            </div>
          </div>

          {/* Distribution per statement */}
          <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="dist-title">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 id="dist-title" className="text-base font-bold text-slate-900">Rating distribution per statement</h2>
                <p className="text-sm text-slate-600">Share of answers at each level · hover a segment for the count</p>
              </div>
              <Button type="button" variant="outline" className="h-9 self-start" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable} data-print-hide>
                {showTable ? "Show as chart" : "Show as table"}
              </Button>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700">
              {levels.map((l, i) => (
                <span key={l} className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: SCALE_COLORS[i] }} />
                  {l} · {en(data.scale.labels[l])}
                </span>
              ))}
            </div>

            {showTable ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-600">
                      <th scope="col" className="py-2 pr-3 font-semibold">Statement</th>
                      {levels.map((l) => <th key={l} scope="col" className="px-2 py-2 text-right font-semibold">{l}</th>)}
                      <th scope="col" className="px-2 py-2 text-right font-semibold">n</th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold">Avg</th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold">Index</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.statements.map((s) => (
                      <tr key={s.key} className="border-t border-slate-200">
                        <th scope="row" className="py-2 pr-3 text-left font-medium">{en(s.short ?? s.label)}</th>
                        {s.percents.map((p, i) => <td key={i} className="px-2 py-2 text-right">{p}%</td>)}
                        <td className="px-2 py-2 text-right">{s.n}</td>
                        <td className="px-2 py-2 text-right font-semibold">{s.average ?? "—"}</td>
                        <td className="px-2 py-2 text-right">{s.index ?? "—"}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="flex min-w-[720px] flex-col gap-2.5">
                  <div className="grid grid-cols-[220px_minmax(0,1fr)_56px_56px_76px] gap-3 text-xs font-semibold text-slate-500">
                    <span>Statement</span><span /><span className="text-right">Avg</span><span className="text-right">Index</span>
                    <span className="text-right">{data.compare_round ? `vs ${data.compare_round.name}` : ""}</span>
                  </div>
                  {data.statements.map((s) => (
                    <div key={s.key} className="grid min-h-10 grid-cols-[220px_minmax(0,1fr)_56px_56px_76px] items-center gap-3" data-print-keep>
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-slate-900">{en(s.short ?? s.label)}</span>
                        {s.short?.am && <span lang="am" className="text-xs text-slate-500">{s.short.am}</span>}
                      </div>
                      <div className="flex h-7 gap-0.5" role="img" aria-label={`${en(s.short ?? s.label)}: ${s.percents.map((p, i) => `${levels[i]}: ${p}%`).join(", ")}`}>
                        {s.percents.map((p, i) =>
                          p > 0 ? (
                            <div
                              key={i}
                              title={`${levels[i]} · ${en(data.scale.labels[levels[i]])}: ${p}% (${s.counts[i]} answers)`}
                              className={`flex min-w-0 items-center justify-center overflow-hidden whitespace-nowrap text-[11px] font-semibold ${i === 0 ? "rounded-l" : ""} ${i === s.percents.length - 1 ? "rounded-r" : ""}`}
                              style={{ flex: `${p} 1 0`, background: SCALE_COLORS[i], color: SCALE_INK[i] }}
                            >
                              {p >= 8 ? `${p}%` : ""}
                            </div>
                          ) : null,
                        )}
                      </div>
                      <span className="text-right text-sm font-semibold">{s.average ?? "—"}</span>
                      <span className="text-right text-sm">{s.index ?? "—"}%</span>
                      <span className="text-right text-sm">{data.compare_round ? <Change value={s.change} /> : ""}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-slate-500">Index = share who answered 4 ({en(data.scale.labels["4"])}) or 5 ({en(data.scale.labels["5"])}).</p>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            {/* Departments */}
            <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3" aria-labelledby="dept-title">
              <div>
                <h2 id="dept-title" className="text-base font-bold text-slate-900">{isExternal ? "Satisfaction by department visited" : "Departments rated by staff"}</h2>
                <p className="text-sm text-slate-600">{isExternal ? "From the QR poster or the department chosen on the website" : "Satisfaction index per department (ratings 4–5)"}</p>
              </div>
              {isExternal
                ? data.byDepartment.length === 0
                  ? <p className="text-sm text-slate-600">No department information yet.</p>
                  : [...data.byDepartment]
                      .sort((a, b) => (b.index ?? -1) - (a.index ?? -1))
                      .map((d) => <BarRow key={d.sectorNodeId ?? "none"} label={d.name ?? "Not specified (website)"} group={d} />)
                : data.departmentRatings.flatMap((dr) =>
                    dr.items.map((item) => <BarRow key={`${dr.questionKey}-${item.key}`} label={en(item.label)} sub={item.label.am} group={item} />),
                  )}
            </section>

            {/* Breakdown by group */}
            <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2" aria-labelledby="group-title">
              <div className="flex flex-col gap-2">
                <h2 id="group-title" className="text-base font-bold text-slate-900">Breakdown by group</h2>
                <div role="group" aria-label="Group by" className="flex flex-wrap gap-1.5" data-print-hide>
                  {data.questions.choice.map((q) => (
                    <button
                      key={q.key}
                      type="button"
                      aria-pressed={groupBy === q.key}
                      onClick={() => setGroupBy(q.key)}
                      className={`h-8 rounded-full border px-3 text-xs ${groupBy === q.key ? "border-primary bg-primary/10 font-semibold text-primary" : "border-slate-300 bg-white text-slate-700"}`}
                    >
                      {en(q.label)}
                    </button>
                  ))}
                </div>
              </div>
              {data.breakdown ? (
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Satisfaction by {en(data.breakdown.label)}</caption>
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th scope="col" className="py-2 font-semibold">{en(data.breakdown.label)}</th>
                      <th scope="col" className="py-2 text-right font-semibold">Responses</th>
                      <th scope="col" className="py-2 text-right font-semibold">Index</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.breakdown.groups.filter((g) => g.n !== 0).map((g) => (
                      <tr key={g.value ?? "none"} className="border-t border-slate-200">
                        <th scope="row" className="py-2.5 text-left font-normal">{en(g.label)}</th>
                        {g.hidden ? (
                          <td colSpan={2} className="py-2.5 text-right"><HiddenGroup group={g} /></td>
                        ) : (
                          <>
                            <td className="py-2.5 text-right">{g.n}</td>
                            <td className="py-2.5 text-right font-semibold">{g.index ?? "—"}%</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-slate-600">Choose a group.</p>
              )}
              <p className="text-xs text-slate-500">Groups under {data.minGroupSize} responses are hidden to protect anonymity.</p>
            </section>
          </div>

          {/* Written answers */}
          {data.questions.text.length > 0 && (
            <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="answers-title">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 id="answers-title" className="text-base font-bold text-slate-900">Written answers</h2>
                <label className="relative w-full sm:w-64" data-print-hide>
                  <span className="sr-only">Search written answers</span>
                  <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search answers" className="h-10 pl-9" />
                </label>
              </div>
              <div role="tablist" aria-label="Question" className="flex flex-wrap gap-1 border-b border-slate-200">
                {data.questions.text.map((q) => (
                  <button
                    key={q.key}
                    type="button"
                    role="tab"
                    aria-selected={textQuestion === q.key}
                    onClick={() => { setQuestion(q.key); setPage(1); }}
                    className={`-mb-px max-w-full truncate border-b-2 px-3 py-2.5 text-left text-sm ${textQuestion === q.key ? "border-primary font-semibold text-primary" : "border-transparent text-slate-600"}`}
                  >
                    {en(q.label)}
                  </button>
                ))}
              </div>
              <div aria-busy={answersLoading} className="flex flex-col">
                {answers?.data.length === 0 && <p className="py-4 text-sm text-slate-600">{search ? "No answers match your search." : "No written answers for this question."}</p>}
                {answers?.data.map((a, i) => (
                  <div key={`${page}-${i}`} className="flex flex-col gap-1 border-b border-slate-100 py-3 last:border-0" data-print-keep>
                    <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed text-slate-900">{a.text}</p>
                    <span className="text-xs text-slate-500">{[a.department?.name, a.period].filter(Boolean).join(" · ")}</span>
                  </div>
                ))}
              </div>
              {answers && answers.meta.totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 text-sm" data-print-hide>
                  <span className="text-slate-600">Page {answers.meta.page} of {answers.meta.totalPages} · {answers.meta.total} answers</span>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="h-9" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                    <Button type="button" variant="outline" className="h-9" disabled={page >= answers.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
