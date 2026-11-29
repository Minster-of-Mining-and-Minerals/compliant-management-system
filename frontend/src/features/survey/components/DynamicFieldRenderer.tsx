"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, Check, Copy, Info, MapPin, Plus, Search, Star, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, RequiredMark } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { TextArea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useGetSurveyDataSourceOptionsQuery } from "@/redux/api/surveyApi";
import SurveyQuestionField, { pickText } from "../component/SurveyQuestionField";
import type { SurveyAnswers, SurveyQuestion, SurveyScale } from "@/redux/types/survey";

interface Props {
  question: SurveyQuestion;
  number?: number;
  value: SurveyAnswers[string] | undefined;
  onChange: (value: SurveyAnswers[string] | undefined) => void;
  allAnswers?: SurveyAnswers;
  error?: string;
  scale: SurveyScale;
  locale: string;
  disabled?: boolean;
}

const LEGACY_TYPES = new Set(["rating", "single_choice", "text", "department_rating"]);

function SignaturePad({
  value,
  onChange,
  disabled,
}: {
  value?: string;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * canvas.width / rect.width,
      y: (e.clientY - rect.top) * canvas.height / rect.height,
    };
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-input dark:bg-card">
        <canvas
          ref={canvasRef}
          width={420}
          height={140}
          onPointerDown={(e) => {
            if (disabled) return;
            drawing.current = true;
            const ctx = canvasRef.current?.getContext("2d");
            if (!ctx) return;
            const p = pos(e);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
          }}
          onPointerMove={(e) => {
            if (!drawing.current || disabled) return;
            const ctx = canvasRef.current?.getContext("2d");
            if (!ctx) return;
            const p = pos(e);
            ctx.lineWidth = 2;
            ctx.lineCap = "round";
            // Keep exported signatures legible on light documents.
            ctx.strokeStyle = "#0f172a";
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }}
          onPointerUp={() => {
            if (!drawing.current) return;
            drawing.current = false;
            if (canvasRef.current) onChange(canvasRef.current.toDataURL("image/png"));
          }}
          className="block w-full touch-none dark:invert"
        />
      </div>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => {
            const ctx = canvasRef.current?.getContext("2d");
            if (ctx && canvasRef.current) {
              ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
              onChange("");
            }
          }}
          className="h-8 text-xs"
        >
          Clear signature
        </Button>
        {value && <span className="dark:text-green-300 text-xs text-green-700">Signature captured</span>}
      </div>
    </div>
  );
}

export default function DynamicFieldRenderer(props: Props) {
  const { question, number, value, onChange, allAnswers, error, scale, locale, disabled } = props;
  const [searchTerm, setSearchTerm] = useState("");

  const dsType = question.dataSource?.type;
  const dsParentId = question.dataSource?.dependsOn
    ? String(allAnswers?.[question.dataSource.dependsOn] ?? "")
    : undefined;
  const shouldFetchDs = Boolean(
    dsType && dsType !== "manual" && (!question.dataSource?.dependsOn || dsParentId),
  );
  const { data: dynamicOptions = [], isFetching: loadingDs } = useGetSurveyDataSourceOptionsQuery(
    { source: dsType || "sectors", parentId: dsParentId },
    { skip: !shouldFetchDs },
  );

  if (question.hidden) return null;

  const isDisabled = Boolean(disabled || question.disabled);
  const isReadOnly = Boolean(question.readOnly);
  const label = pickText(question.label, locale);
  const description = pickText(question.description, locale);
  const placeholder = pickText(question.placeholder, locale);
  const helpText = pickText(question.helpText, locale);

  // Preserve exact legacy rendering for v1 survey types
  if (LEGACY_TYPES.has(question.type)) {
    return (
      <div className="flex flex-col gap-1">
        <SurveyQuestionField {...props} disabled={isDisabled || isReadOnly} />
        {helpText && <p className="dark:text-muted-foreground text-xs text-slate-500">{helpText}</p>}
      </div>
    );
  }

  /* ---------------- Display Components ---------------- */
  if (question.type === "heading") {
    return (
      <div className="pt-2">
        <h3 className="dark:text-foreground text-base font-bold text-slate-900">{label}</h3>
        {description && <p className="dark:text-muted-foreground mt-0.5 text-sm text-slate-600">{description}</p>}
      </div>
    );
  }

  if (question.type === "paragraph") {
    return <p className="dark:text-foreground text-sm leading-relaxed text-slate-700">{label}</p>;
  }

  if (question.type === "divider") {
    return <hr className="dark:border-border my-2 border-slate-200" />;
  }

  if (question.type === "info_banner") {
    const variant = question.variant ?? "info";
    const styles =
      variant === "warning"
        ? "dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 bg-amber-50 text-amber-900"
        : variant === "success"
          ? "dark:border-green-400/40 dark:bg-green-950/60 dark:text-green-300 border-green-200 bg-green-50 text-green-900"
          : "dark:border-blue-400/40 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 bg-blue-50 text-blue-900";
    return (
      <div className={cn("flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm", styles)}>
        {variant === "warning" ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{label}</span>
          {description && <span className="text-xs opacity-90">{description}</span>}
        </div>
      </div>
    );
  }

  /* ---------------- Basic Inputs ---------------- */
  if (
    question.type === "short_text" ||
    question.type === "email" ||
    question.type === "phone" ||
    question.type === "url" ||
    question.type === "password" ||
    question.type === "number" ||
    question.type === "decimal"
  ) {
    const inputType =
      question.type === "number" || question.type === "decimal"
        ? "number"
        : question.type === "phone"
          ? "tel"
          : question.type === "short_text"
            ? "text"
            : question.type;

    return (
      <Field
        id={`q-${question.key}`}
        label={number ? `${number}. ${label}` : label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <Input
          type={inputType}
          step={question.type === "decimal" ? 0.01 : question.type === "number" ? 1 : undefined}
          value={value ?? ""}
          placeholder={placeholder}
          disabled={isDisabled}
          readOnly={isReadOnly}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 rounded-lg text-base sm:text-sm"
        />
      </Field>
    );
  }

  if (question.type === "long_text") {
    return (
      <Field
        id={`q-${question.key}`}
        label={number ? `${number}. ${label}` : label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <TextArea
          rows={4}
          maxLength={question.validation?.maxLength ?? question.maxLength ?? 2000}
          placeholder={placeholder}
          value={typeof value === "string" ? value : ""}
          disabled={isDisabled || isReadOnly}
          onChange={(val) => onChange(val)}
          className="w-full rounded-lg text-base sm:text-sm"
        />
      </Field>
    );
  }

  if (question.type === "yes_no") {
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex gap-2">
          {(["yes", "no"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={isDisabled || isReadOnly}
              onClick={() => onChange(opt)}
              className={cn(
                "min-h-10 flex-1 rounded-lg border px-4 text-sm font-medium capitalize transition-colors",
                value === opt
                  ? "border-primary bg-primary/10 font-semibold text-primary"
                  : "dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
              )}
            >
              {opt === "yes" ? (locale === "am" ? "አዎ" : "Yes") : locale === "am" ? "አይ" : "No"}
            </button>
          ))}
        </div>
      </Field>
    );
  }

  if (question.type === "checkbox") {
    return (
      <Field
        id={`q-${question.key}`}
        label=""
        error={error}
        description={helpText || undefined}
      >
        <label className="dark:border-border dark:bg-card dark:text-foreground flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900">
          <input
            type="checkbox"
            checked={Boolean(value)}
            disabled={isDisabled || isReadOnly}
            onChange={(e) => onChange(e.target.checked)}
            className="dark:border-border mt-0.5 h-4 w-4 rounded border-slate-300"
          />
          <span>
            {label}
            {question.required && <RequiredMark />}
          </span>
        </label>
      </Field>
    );
  }

  /* ---------------- Selection Fields ---------------- */
  if (question.type === "dropdown" || question.type === "searchable_dropdown" || question.type === "dependent_dropdown") {
    const rawOptions =
      dsType && dsType !== "manual" ? dynamicOptions : question.options ?? [];
    const filtered =
      question.type === "searchable_dropdown" && searchTerm.trim()
        ? rawOptions.filter((o) =>
            pickText(o.label, locale).toLowerCase().includes(searchTerm.toLowerCase()),
          )
        : rawOptions;

    const waitingOnParent = Boolean(question.dataSource?.dependsOn && !dsParentId);

    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <Select
          value={typeof value === "string" ? value : ""}
          onValueChange={(v) => onChange(v)}
          disabled={isDisabled || isReadOnly || waitingOnParent}
        >
          <SelectTrigger className="h-11 w-full text-base sm:text-sm">
            <SelectValue
              placeholder={
                waitingOnParent
                  ? "Select parent option first..."
                  : loadingDs
                    ? "Loading..."
                    : placeholder || (locale === "am" ? "ይምረጡ..." : "Select an option...")
              }
            />
          </SelectTrigger>
          <SelectContent>
            {question.type === "searchable_dropdown" && (
              <div className="dark:border-border flex items-center gap-1.5 border-b border-slate-100 px-2 pb-2 pt-1">
                <Search className="dark:text-muted-foreground h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search..."
                  className="w-full bg-transparent text-xs outline-none"
                />
              </div>
            )}
            {filtered.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {pickText(opt.label, locale)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    );
  }

  if (question.type === "multiple_choice" || question.type === "multi_select") {
    const selected: string[] = Array.isArray(value) ? value : [];
    const toggle = (optVal: string) => {
      if (selected.includes(optVal)) {
        onChange(selected.filter((x) => x !== optVal));
      } else {
        onChange([...selected, optVal]);
      }
    };
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex flex-col gap-2">
          {question.options.map((opt) => {
            const checked = selected.includes(opt.value);
            return (
              <label
                key={opt.value}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm transition-colors",
                  checked
                    ? "border-primary bg-primary/5 font-medium text-primary"
                    : "dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={isDisabled || isReadOnly}
                  onChange={() => toggle(opt.value)}
                  className="dark:border-border h-4 w-4 rounded border-slate-300"
                />
                <span>{pickText(opt.label, locale)}</span>
              </label>
            );
          })}
        </div>
      </Field>
    );
  }

  /* ---------------- Date & Time Fields ---------------- */
  if (question.type === "date" || question.type === "time" || question.type === "datetime") {
    const htmlType = question.type === "datetime" ? "datetime-local" : question.type;
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <Input
          type={htmlType}
          value={typeof value === "string" ? value : ""}
          disabled={isDisabled}
          readOnly={isReadOnly}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 rounded-lg text-base sm:text-sm"
        />
      </Field>
    );
  }

  if (question.type === "date_range") {
    const range = (value && typeof value === "object" ? value : { start: "", end: "" }) as {
      start?: string;
      end?: string;
    };
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            type="date"
            value={range.start ?? ""}
            disabled={isDisabled}
            readOnly={isReadOnly}
            onChange={(e) => onChange({ ...range, start: e.target.value })}
            className="h-11 rounded-lg"
          />
          <Input
            type="date"
            value={range.end ?? ""}
            disabled={isDisabled}
            readOnly={isReadOnly}
            onChange={(e) => onChange({ ...range, end: e.target.value })}
            className="h-11 rounded-lg"
          />
        </div>
      </Field>
    );
  }

  /* ---------------- Survey & Assessment Fields ---------------- */
  if (question.type === "star_rating") {
    const maxStars = question.maxStars ?? scale.max ?? 5;
    const current = typeof value === "number" ? value : 0;
    return (
      <Field
        id={`q-${question.key}`}
        label={number ? `${number}. ${label}` : label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex items-center gap-1.5">
          {Array.from({ length: maxStars }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              disabled={isDisabled || isReadOnly}
              onClick={() => onChange(n)}
              aria-label={`${n} stars`}
              className="rounded p-1 transition-transform hover:scale-110"
            >
              <Star
                className={cn(
                  "h-7 w-7",
                  n <= current ? "fill-amber-400 text-amber-400" : "text-slate-300",
                )}
              />
            </button>
          ))}
        </div>
      </Field>
    );
  }

  if (question.type === "likert") {
    const levels: number[] = [];
    for (let v = scale.min; v <= scale.max; v += 1) levels.push(v);
    return (
      <Field
        id={`q-${question.key}`}
        label={number ? `${number}. ${label}` : label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {levels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              disabled={isDisabled || isReadOnly}
              onClick={() => onChange(lvl)}
              className={cn(
                "flex flex-col items-center justify-center rounded-lg border px-2 py-2.5 text-center text-xs transition-colors",
                value === lvl
                  ? "border-primary bg-primary text-primary-foreground font-semibold"
                  : "dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
              )}
            >
              <span className="text-sm font-bold">{lvl}</span>
              <span className="mt-0.5 line-clamp-2">{pickText(scale.labels[String(lvl)], locale)}</span>
            </button>
          ))}
        </div>
      </Field>
    );
  }

  if (question.type === "matrix") {
    const answers = (value && typeof value === "object" ? value : {}) as Record<string, string>;
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="dark:border-border overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="dark:bg-muted bg-slate-50">
                <th className="dark:text-muted-foreground p-2.5 text-left font-medium text-slate-600" />
                {question.columns.map((c) => (
                  <th key={c.value} className="dark:text-foreground p-2.5 text-center font-medium text-slate-700">
                    {pickText(c.label, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {question.rows.map((r) => (
                <tr key={r.key} className="dark:border-border border-t border-slate-100">
                  <td className="dark:text-foreground p-2.5 font-medium text-slate-900">{pickText(r.label, locale)}</td>
                  {question.columns.map((c) => {
                    const selected = answers[r.key] === c.value;
                    return (
                      <td key={c.value} className="p-2.5 text-center">
                        <button
                          type="button"
                          disabled={isDisabled || isReadOnly}
                          onClick={() => onChange({ ...answers, [r.key]: c.value })}
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "dark:border-border dark:bg-card border-slate-300 bg-white hover:border-primary",
                          )}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Field>
    );
  }

  if (question.type === "ranking") {
    const order: string[] =
      Array.isArray(value) && value.length === question.options.length
        ? value
        : question.options.map((o) => o.value);

    const move = (idx: number, dir: -1 | 1) => {
      const next = [...order];
      const [item] = next.splice(idx, 1);
      next.splice(idx + dir, 0, item);
      onChange(next);
    };

    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex flex-col gap-1.5">
          {order.map((val, idx) => {
            const opt = question.options.find((o) => o.value === val);
            if (!opt) return null;
            return (
              <div
                key={val}
                className="dark:border-border dark:bg-card flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <span className="dark:text-foreground flex items-center gap-2 font-medium text-slate-800">
                  <span className="dark:bg-muted dark:text-muted-foreground flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                    {idx + 1}
                  </span>
                  {pickText(opt.label, locale)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0 || isDisabled || isReadOnly}
                    onClick={() => move(idx, -1)}
                    className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === order.length - 1 || isDisabled || isReadOnly}
                    onClick={() => move(idx, 1)}
                    className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Field>
    );
  }

  /* ---------------- Phase 2 Advanced Fields ---------------- */
  if (question.type === "calculated" || question.type === "readonly") {
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="dark:border-border dark:bg-muted dark:text-foreground flex h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
          {value !== undefined && value !== null && value !== "" ? String(value) : "—"}
          {question.calculation?.unit ? ` ${question.calculation.unit}` : ""}
        </div>
      </Field>
    );
  }

  if (question.type === "repeater") {
    const records: Record<string, unknown>[] = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
    const maxRec = question.maxRecords ?? 20;
    const minRec = question.minRecords ?? 0;

    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex flex-col gap-3">
          {records.map((rec, ri) => (
            <div key={ri} className="dark:border-border dark:bg-muted/70 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="dark:border-border mb-3 flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="dark:text-foreground text-xs font-bold text-slate-700">Record #{ri + 1}</span>
                <div className="flex items-center gap-1">
                  {records.length < maxRec && (
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => onChange([...records, { ...rec }])}
                      className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-500 hover:bg-slate-200"
                      title="Duplicate record"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {records.length > minRec && (
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => onChange(records.filter((_, idx) => idx !== ri))}
                      className="dark:text-muted-foreground dark:hover:bg-red-950/60 dark:hover:text-red-300 rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      title="Remove record"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                {question.children.map((child) => (
                  <div key={child.key} className="col-span-1 sm:col-span-6">
                    <DynamicFieldRenderer
                      question={child}
                      value={rec[child.key]}
                      allAnswers={allAnswers}
                      onChange={(cVal) => {
                        const next = [...records];
                        next[ri] = { ...next[ri], [child.key]: cVal };
                        onChange(next);
                      }}
                      scale={scale}
                      locale={locale}
                      disabled={isDisabled}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
          {records.length < maxRec && (
            <Button
              type="button"
              variant="outline"
              disabled={isDisabled}
              onClick={() => onChange([...records, {}])}
              className="h-9 self-start text-xs"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add record
            </Button>
          )}
        </div>
      </Field>
    );
  }

  if (question.type === "file_upload" || question.type === "image_upload") {
    const files: { name: string; size: number }[] = Array.isArray(value) ? value : [];
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex flex-col gap-2">
          <label className="dark:border-border dark:bg-muted flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-primary/60">
            <Upload className="dark:text-muted-foreground h-5 w-5 text-slate-500" />
            <span className="dark:text-foreground text-xs font-medium text-slate-700">
              {question.type === "image_upload" ? "Click to select image(s)" : "Click to attach file(s)"}
            </span>
            <input
              type="file"
              multiple
              accept={question.type === "image_upload" ? "image/*" : undefined}
              disabled={isDisabled || isReadOnly}
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []).map((f) => ({
                  name: f.name,
                  size: f.size,
                  type: f.type,
                }));
                onChange(list);
              }}
              className="hidden"
            />
          </label>
          {files.length > 0 && (
            <ul className="dark:text-muted-foreground space-y-1 text-xs text-slate-600">
              {files.map((f, i) => (
                <li key={i}>{f.name} ({Math.round(f.size / 1024)} KB)</li>
              ))}
            </ul>
          )}
        </div>
      </Field>
    );
  }

  if (question.type === "signature") {
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <SignaturePad
          value={typeof value === "string" ? value : undefined}
          onChange={(dataUrl) => onChange(dataUrl)}
          disabled={isDisabled || isReadOnly}
        />
      </Field>
    );
  }

  if (question.type === "gps") {
    const coords = value as { lat?: number; lng?: number } | undefined;
    return (
      <Field
        id={`q-${question.key}`}
        label={label}
        required={question.required}
        error={error}
        description={description || helpText || undefined}
        labelClassName="dark:text-foreground text-sm font-semibold text-slate-900"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={isDisabled || isReadOnly}
            onClick={() => {
              if (!navigator.geolocation) return;
              navigator.geolocation.getCurrentPosition((p) => {
                onChange({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) });
              });
            }}
            className="h-10 text-xs"
          >
            <MapPin className="mr-1.5 h-4 w-4" />
            Capture GPS Location
          </Button>
          {coords?.lat !== undefined && (
            <span className="dark:text-foreground font-mono text-xs text-slate-700">
              {coords.lat}, {coords.lng}
            </span>
          )}
        </div>
      </Field>
    );
  }

  return null;
}
