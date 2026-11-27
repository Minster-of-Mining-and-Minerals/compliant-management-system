"use client";

import { useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Printer, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { useListSurveyQrCodesQuery } from "@/redux/api/surveyApi";

/**
 * Printable A4 poster for one service desk. "Print / Save as PDF" uses the
 * browser's print dialog; the app's sidebar and header are hidden when printing.
 */
export default function QrPosterPage({ surveyId, qrCodeId }: { surveyId: string; qrCodeId: string }) {
  const { data: codes = [], isLoading } = useListSurveyQrCodesQuery(surveyId);
  const qr = codes.find((c) => c.qr_code_id === qrCodeId);

  // The link points at this server, so it is only known in the browser
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const link = qr && origin ? `${origin}/am/survey?qr=${qr.code}` : "";

  if (isLoading) return <div className="m-6 h-[600px] animate-pulse rounded-xl bg-white dark:bg-muted" aria-hidden />;
  if (!qr || !qr.is_active) {
    return (
      <div className="m-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-border dark:bg-card">
        <span className="font-semibold">This QR code was not found or is inactive.</span>
        <Link href="/survey-admin" className="text-primary hover:underline">Back to surveys</Link>
      </div>
    );
  }

  const deptName = qr.department?.name_am || qr.department?.name || "";

  return (
    <div className="flex flex-col items-center gap-4 p-4 sm:p-6 print:p-0">
      <div className="flex w-full max-w-[210mm] flex-wrap justify-between gap-3" data-print-hide>
        <Link href="/survey-admin" className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm hover:bg-slate-50 dark:border-border dark:bg-card dark:hover:bg-accent">
          <ArrowLeft aria-hidden className="h-4 w-4" /> Back
        </Link>
        <Button type="button" onClick={() => window.print()} className="h-10 bg-primary text-primary-foreground hover:bg-primary/90">
          <Printer aria-hidden className="h-4 w-4" /> Print / Save as PDF
        </Button>
      </div>

      {/* A4 poster */}
      <article className="flex aspect-[210/297] w-full max-w-[210mm] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <header className="flex items-center gap-4 bg-[#073a55] px-[8%] py-[5%] text-white">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white">
            <span className="h-9 w-9 rounded-full border-[6px] border-golden-bright" aria-hidden />
          </span>
          <div className="flex flex-col">
            <span lang="am" className="text-2xl font-bold">የማዕድን ሚኒስቴር</span>
            <span className="text-base text-slate-200">Ministry of Mines</span>
          </div>
        </header>

        <div className="flex flex-1 flex-col items-center justify-evenly gap-4 px-[8%] text-center">
          <div className="flex flex-col gap-1">
            <h1 lang="am" className="text-4xl font-bold leading-tight text-[#073a55] sm:text-5xl">አገልግሎታችንን ይገምግሙ</h1>
            <span className="text-xl text-slate-600">Rate our service</span>
          </div>

          <span lang="am" className="rounded-full border border-golden-bright bg-amber-50 px-5 py-2 text-lg font-semibold text-amber-900">
            {deptName}
            {qr.department?.name_am && qr.department.name !== qr.department.name_am && <span className="font-normal" lang="en"> · {qr.department.name}</span>}
          </span>

          <div className="rounded-2xl border-2 border-slate-200 p-4">
            {link ? <QRCodeSVG value={link} size={240} level="M" marginSize={0} title={`Survey link for ${qr.department?.name ?? "this desk"}`} /> : <div className="h-[240px] w-[240px]" />}
          </div>

          <ol className="grid w-full grid-cols-3 gap-4">
            {[
              ["1", "ኮዱን በስልክዎ ይቃኙ", "Scan the code"],
              ["2", "8 አጭር ጥያቄዎችን ይመልሱ", "Answer 8 short questions"],
              ["3", "ያስገቡ — 2 ደቂቃ ብቻ", "Submit — 2 minutes"],
            ].map(([n, am, enText]) => (
              <li key={n} className="flex flex-col items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#073a55] font-bold text-white">{n}</span>
                <span lang="am" className="text-base leading-snug">{am}</span>
                <span className="text-xs text-slate-500">{enText}</span>
              </li>
            ))}
          </ol>
        </div>

        <footer className="flex items-center justify-between gap-4 border-t border-slate-200 px-[8%] py-[4%] text-sm text-slate-600">
          <span className="flex items-center gap-2" lang="am">
            <ShieldCheck aria-hidden className="h-4 w-4 text-[#073a55]" /> ስምዎን መጻፍ አያስፈልግም
          </span>
          <span className="break-all font-mono text-xs">{link.replace(/^https?:\/\//, "")}</span>
        </footer>
      </article>
    </div>
  );
}
