"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BarChart3, Copy, Download, Lock, Pencil, Plus, Printer, QrCode, Radio } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useCreateSurveyQrCodeMutation,
  useCreateSurveyRoundMutation,
  useListSurveyQrCodesQuery,
  useListSurveysQuery,
  useUpdateSurveyQrCodeMutation,
  useUpdateSurveyRoundStatusMutation,
} from "@/redux/api/surveyApi";
import type { RoundStatus, SurveyListItem, SurveyRoundSummary } from "@/redux/types/survey";
import { formatDate } from "@/utils/date";
import { serverFieldErrors, type FormErrors } from "@/utils/validation";
import { downloadSurveyExport } from "../downloadSurveyExport";
import { useDepartmentOptions } from "../useDepartmentOptions";

/* ---------------- Small pieces ---------------- */

const STATUS_STYLE: Record<RoundStatus, { label: string; className: string; icon: typeof Radio }> = {
  open: { label: "Open", className: "bg-green-50 text-green-800", icon: Radio },
  closed: { label: "Closed", className: "bg-slate-100 text-slate-700", icon: Lock },
  draft: { label: "Draft", className: "bg-amber-50 text-amber-900", icon: Pencil },
};

function StatusBadge({ status }: { status: RoundStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>
      <s.icon aria-hidden className="h-3 w-3" />
      {s.label}
    </span>
  );
}

const period = (r: SurveyRoundSummary) =>
  r.opens_at || r.closes_at
    ? `${r.opens_at ? formatDate(r.opens_at) : "—"} – ${r.closes_at ? formatDate(r.closes_at) : "—"}`
    : "No dates set";

function ResponsesCell({ round, audience }: { round: SurveyRoundSummary; audience: SurveyListItem["audience"] }) {
  if (audience === "internal" && round.eligible_staff) {
    const pct = Math.round(((round.participants ?? 0) / round.eligible_staff) * 100);
    return (
      <div className="flex min-w-36 flex-col gap-1.5">
        <span>
          {round.participants ?? 0} of {round.eligible_staff} staff · {pct}%
        </span>
        <div className="h-1.5 rounded-full bg-slate-200" aria-hidden>
          <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.min(pct, 100)}%` }} />
        </div>
      </div>
    );
  }
  return <span>{round.responses} responses</span>;
}

/* ---------------- New round dialog ---------------- */

function NewRoundDialog({ survey, onClose }: { survey: SurveyListItem | null; onClose: () => void }) {
  const [createRound, { isLoading }] = useCreateSurveyRoundMutation();
  const [name, setName] = useState("");
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [errors, setErrors] = useState<FormErrors<"name" | "closes_at">>({});

  const close = () => {
    setName("");
    setOpensAt("");
    setClosesAt("");
    setErrors({});
    onClose();
  };

  const submit = async () => {
    if (!survey) return;
    const next: FormErrors<"name" | "closes_at"> = {
      name: name.trim().length < 2 ? "Enter a round name, e.g. 2027 Q1" : undefined,
      closes_at: opensAt && closesAt && closesAt <= opensAt ? "The closing date must be after the opening date" : undefined,
    };
    setErrors(next);
    if (next.name || next.closes_at) {
      focusFirstInvalid();
      return;
    }
    try {
      await createRound({
        surveyId: survey.survey_id,
        name: name.trim(),
        opens_at: opensAt ? new Date(`${opensAt}T00:00:00`).toISOString() : null,
        closes_at: closesAt ? new Date(`${closesAt}T23:59:59`).toISOString() : null,
      }).unwrap();
      toast.success("Round created as a draft. Open it when you are ready.");
      close();
    } catch (err) {
      const fieldErrors = serverFieldErrors(err, { name: "name", closes_at: "closes_at" });
      if (fieldErrors) {
        setErrors(fieldErrors);
        focusFirstInvalid();
      } else {
        toast.error((err as { data?: { message?: string } })?.data?.message || "Could not create the round");
      }
    }
  };

  return (
    <Dialog open={Boolean(survey)} onOpenChange={(open) => !open && !isLoading && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New round</DialogTitle>
          <DialogDescription>{survey?.title} · uses the latest version of its questions.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2">
          <Field label="Round name" required error={errors.name} description="For example 2027 Q1">
            <Input value={name} onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: undefined })); }} className="h-10" />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Opens" description="Optional">
              <Input type="date" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} className="h-10" />
            </Field>
            <Field label="Closes" error={errors.closes_at} description="Optional">
              <Input type="date" value={closesAt} onChange={(e) => { setClosesAt(e.target.value); setErrors((p) => ({ ...p, closes_at: undefined })); }} className="h-10" />
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={close} disabled={isLoading}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={isLoading} className="bg-primary text-white hover:bg-primary/90">
            {isLoading ? "Creating..." : "Create round"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- QR codes (external survey) ---------------- */

function QrCodesSection({ survey }: { survey: SurveyListItem }) {
  const { data: codes = [], isLoading } = useListSurveyQrCodesQuery(survey.survey_id);
  const { options: departmentOptions } = useDepartmentOptions();
  const [createQr, { isLoading: creating }] = useCreateSurveyQrCodeMutation();
  const [updateQr] = useUpdateSurveyQrCodeMutation();
  const [departmentId, setDepartmentId] = useState("");
  const [error, setError] = useState<string | undefined>();

  const surveyLink = (code: string) => `${window.location.origin}/am/survey?qr=${code}`;

  const addCode = async () => {
    if (!departmentId) {
      setError("Choose a department");
      focusFirstInvalid();
      return;
    }
    try {
      await createQr({ surveyId: survey.survey_id, sector_node_id: departmentId }).unwrap();
      toast.success("QR code ready");
      setDepartmentId("");
    } catch (err) {
      toast.error((err as { data?: { message?: string } })?.data?.message || "Could not create the QR code");
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-bold text-slate-900">QR posters for service desks</h3>
        <p className="text-sm text-slate-600">Each code opens the public survey with its department already selected.</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Select value={departmentId} onValueChange={(v) => { setDepartmentId(v); setError(undefined); }}>
          <Field label="Department" error={error} className="flex-1">
            <SelectTrigger className="h-10 w-full">
              <SelectValue placeholder="Select a department or service desk" />
            </SelectTrigger>
          </Field>
          <SelectContent className="max-h-72">
            {departmentOptions.map((o) => (
              <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" onClick={addCode} disabled={creating} className="h-10 bg-primary text-white hover:bg-primary/90">
          <QrCode aria-hidden className="h-4 w-4" />
          {creating ? "Creating..." : "Create QR code"}
        </Button>
      </div>

      {isLoading ? (
        <div className="h-16 animate-pulse rounded-lg bg-slate-100" aria-hidden />
      ) : codes.length === 0 ? (
        <p className="text-sm text-slate-600">No QR codes yet.</p>
      ) : (
        <ul className="flex flex-col">
          {codes.map((qr) => (
            <li key={qr.qr_code_id} className="flex flex-col gap-2 border-t border-slate-200 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col">
                <span className={`font-medium ${qr.is_active ? "text-slate-900" : "text-slate-500 line-through"}`}>{qr.department?.name ?? "Unknown department"}</span>
                <span className="font-mono text-xs text-slate-500">{qr.code}{qr.is_active ? "" : " · inactive"}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {qr.is_active && (
                  <>
                    <Link href={`/survey-admin/poster/${survey.survey_id}/${qr.qr_code_id}`} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 px-3 text-sm hover:bg-slate-50">
                      <Printer aria-hidden className="h-4 w-4" /> Poster
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(surveyLink(qr.code));
                          toast.success("Link copied");
                        } catch {
                          toast.error("Could not copy the link");
                        }
                      }}
                    >
                      <Copy aria-hidden className="h-4 w-4" /> Copy link
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="h-9"
                  onClick={() => updateQr({ surveyId: survey.survey_id, qrCodeId: qr.qr_code_id, is_active: !qr.is_active })}
                >
                  {qr.is_active ? "Deactivate" : "Activate"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- Page ---------------- */

export default function SurveyAdminPage() {
  const { can } = usePermissions();
  const canManage = can("SURVEY:MANAGE");
  const canViewResults = can("SURVEY:VIEW_RESULTS");
  const { data: surveys = [], isLoading, isError, refetch } = useListSurveysQuery();
  const [updateStatus, { isLoading: changingStatus }] = useUpdateSurveyRoundStatusMutation();
  const [newRoundFor, setNewRoundFor] = useState<SurveyListItem | null>(null);
  const [closing, setClosing] = useState<SurveyRoundSummary | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const changeStatus = async (round: SurveyRoundSummary, status: "open" | "closed") => {
    try {
      await updateStatus({ roundId: round.round_id, status }).unwrap();
      toast.success(status === "open" ? `${round.name} is now open` : `${round.name} is closed`);
      setClosing(null);
    } catch (err) {
      toast.error((err as { data?: { message?: string } })?.data?.message || "Could not change the round status");
    }
  };

  const exportRound = async (round: SurveyRoundSummary) => {
    setExporting(round.round_id);
    try {
      await downloadSurveyExport(round.round_id);
    } catch {
      toast.error("Could not create the Excel file");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-slate-900">Satisfaction surveys</h1>
        <p className="text-sm text-slate-600">Run survey rounds, print QR posters and see results. Answers are anonymous.</p>
      </div>

      {isLoading && <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" aria-hidden />}
      {isError && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5">
          <span className="font-semibold">Surveys could not be loaded.</span>
          <Button type="button" variant="outline" onClick={() => refetch()} className="self-start">Try again</Button>
        </div>
      )}

      {surveys.map((survey) => (
        <section key={survey.survey_id} className="flex flex-col gap-4" aria-labelledby={`survey-${survey.code}`}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <h2 id={`survey-${survey.code}`} className="text-lg font-bold text-slate-900">{survey.title}</h2>
              <span className="text-sm text-slate-600">
                {survey.audience === "internal" ? "Staff · anonymous · one response per person" : "Public · QR codes and website · CAPTCHA"}
                {" · "}questions version {survey.latest_version}
              </span>
            </div>
            {canManage && (
              <Button type="button" onClick={() => setNewRoundFor(survey)} className="h-10 self-start bg-primary text-white hover:bg-primary/90 sm:self-center">
                <Plus aria-hidden className="h-4 w-4" /> New round
              </Button>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[860px] border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-slate-600">
                  <th scope="col" className="px-4 py-3 font-semibold">Round</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Open period</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Responses</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {survey.rounds.length === 0 && (
                  <tr className="border-t border-slate-200">
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-600">No rounds yet{canManage ? " — create one with “New round”." : "."}</td>
                  </tr>
                )}
                {survey.rounds.map((round) => (
                  <tr key={round.round_id} className="h-16 border-t border-slate-200">
                    <td className="px-4 py-3 font-medium text-slate-900">{round.name}</td>
                    <td className="px-4 py-3"><StatusBadge status={round.status} /></td>
                    <td className="px-4 py-3 text-slate-600">{period(round)}</td>
                    <td className="px-4 py-3"><ResponsesCell round={round} audience={survey.audience} /></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {canViewResults && (
                          <>
                            <Link href={`/survey-admin/results/${round.round_id}`} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-white hover:bg-primary/90">
                              <BarChart3 aria-hidden className="h-4 w-4" /> Results
                            </Link>
                            <Button type="button" variant="outline" className="h-9" onClick={() => exportRound(round)} disabled={exporting === round.round_id}>
                              <Download aria-hidden className="h-4 w-4" /> {exporting === round.round_id ? "Exporting..." : "Excel"}
                            </Button>
                          </>
                        )}
                        {canManage && round.status !== "open" && (
                          <Button type="button" variant="outline" className="h-9" onClick={() => changeStatus(round, "open")} disabled={changingStatus}>
                            {round.status === "closed" ? "Reopen" : "Open"}
                          </Button>
                        )}
                        {canManage && round.status === "open" && (
                          <Button type="button" variant="outline" className="h-9" onClick={() => setClosing(round)} disabled={changingStatus}>
                            Close
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canManage && survey.audience === "external" && <QrCodesSection survey={survey} />}
        </section>
      ))}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">Privacy rules</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-700">
          <li>Answers are stored without a user ID, and only with the date (no time).</li>
          <li>For staff, a separate list records only who has answered, to stop double answers.</li>
          <li>No scores are shown under 5 responses, and groups smaller than 5 are hidden.</li>
          <li>When only one group would be hidden, a second one is hidden too, so it cannot be worked out.</li>
        </ul>
      </section>

      <NewRoundDialog survey={newRoundFor} onClose={() => setNewRoundFor(null)} />

      <Dialog open={Boolean(closing)} onOpenChange={(open) => !open && setClosing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Close {closing?.name}?</DialogTitle>
            <DialogDescription>No more answers will be accepted. You can reopen the round later if no other round of this survey is open.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setClosing(null)}>Cancel</Button>
            <Button type="button" onClick={() => closing && changeStatus(closing, "closed")} disabled={changingStatus} className="bg-primary text-white hover:bg-primary/90">
              Close round
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
