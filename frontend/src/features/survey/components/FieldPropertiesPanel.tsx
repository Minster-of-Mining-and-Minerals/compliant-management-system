"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getFieldMeta } from "../fields/fieldRegistry";
import type { Bilingual, FieldWidth, SurveyQuestion, SurveySection } from "@/redux/types/survey";

type PropTab = "general" | "options" | "validation" | "data" | "appearance" | "advanced";

const emptyBilingual = (): Bilingual => ({ en: "", am: "" });
const uid = () => `opt_${Math.random().toString(36).slice(2, 8)}`;

function BilingualPair({
  label,
  value,
  onChange,
  requiredEn,
  disabled,
  placeholderEn,
  placeholderAm,
}: {
  label: string;
  value: Bilingual;
  onChange: (v: Bilingual) => void;
  requiredEn?: boolean;
  disabled?: boolean;
  placeholderEn?: string;
  placeholderAm?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="dark:text-foreground text-xs font-semibold text-slate-700">
        {label}
        {requiredEn && <span className="dark:text-red-300 ml-0.5 text-red-600">*</span>}
      </span>
      <div className="flex flex-col gap-2">
        <div>
          <label className="dark:text-muted-foreground mb-1 block text-[11px] font-medium text-slate-500">English</label>
          <Input
            value={value.en}
            onChange={(e) => onChange({ ...value, en: e.target.value })}
            disabled={disabled}
            placeholder={placeholderEn}
            className="h-9 text-sm"
          />
        </div>
        <div>
          <label className="dark:text-muted-foreground mb-1 block text-[11px] font-medium text-slate-500">Amharic</label>
          <Input
            value={value.am}
            onChange={(e) => onChange({ ...value, am: e.target.value })}
            disabled={disabled}
            placeholder={placeholderAm}
            className="h-9 text-sm"
          />
        </div>
      </div>
    </div>
  );
}

interface FieldPropertiesPanelProps {
  selectedField: SurveyQuestion | null;
  selectedSection: SurveySection | null;
  onUpdateField: (q: SurveyQuestion) => void;
  onUpdateSection: (s: SurveySection) => void;
  disabled?: boolean;
}

export default function FieldPropertiesPanel({
  selectedField,
  selectedSection,
  onUpdateField,
  onUpdateSection,
  disabled,
}: FieldPropertiesPanelProps) {
  const [tab, setTab] = useState<PropTab>("general");

  if (!selectedField && !selectedSection) {
    return (
      <div className="dark:text-muted-foreground flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-500">
        Select a field or section on the canvas to configure its properties.
      </div>
    );
  }

  /* ---------------- Section Properties ---------------- */
  if (!selectedField && selectedSection) {
    return (
      <div className="flex flex-col gap-4 p-4">
        <div className="dark:border-border border-b border-slate-200 pb-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-primary">Section Settings</span>
          <h3 className="dark:text-foreground text-sm font-bold text-slate-900">
            {selectedSection.title.en || "(untitled section)"}
          </h3>
        </div>

        <BilingualPair
          label="Section title"
          value={selectedSection.title}
          onChange={(title) => onUpdateSection({ ...selectedSection, title })}
          requiredEn
          disabled={disabled}
        />

        <BilingualPair
          label="Section description (optional)"
          value={selectedSection.description ?? emptyBilingual()}
          onChange={(description) => onUpdateSection({ ...selectedSection, description })}
          disabled={disabled}
        />

        <div className="flex flex-col gap-1.5">
          <label className="dark:text-foreground text-xs font-semibold text-slate-700">Section ID</label>
          <Input
            value={selectedSection.key}
            onChange={(e) => onUpdateSection({ ...selectedSection, key: e.target.value })}
            disabled={disabled}
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    );
  }

  /* ---------------- Field Properties ---------------- */
  const q = selectedField!;
  const meta = getFieldMeta(q.type);

  const tabs: { id: PropTab; label: string; show: boolean }[] = [
    { id: "general", label: "General", show: true },
    { id: "options", label: "Options", show: Boolean(meta?.supportsOptions || q.type === "department_rating" || q.type === "matrix" || q.type === "repeater") },
    { id: "data", label: "Data / Formula", show: Boolean(meta?.supportsOptions || q.type === "calculated" || q.type === "dependent_dropdown") },
    { id: "validation", label: "Validation", show: !meta?.isDisplayOnly },
    { id: "appearance", label: "Layout", show: true },
    { id: "advanced", label: "Advanced", show: true },
  ];

  const visibleTabs = tabs.filter((t) => t.show);
  const activeTab = visibleTabs.some((t) => t.id === tab) ? tab : "general";

  return (
    <div className="flex flex-col">
      <div className="dark:border-border border-b border-slate-200 px-4 py-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">
          {meta?.label ?? q.type}
        </span>
        <h3 className="dark:text-foreground truncate text-sm font-bold text-slate-900">
          {q.label.en || q.label.am || "(untitled field)"}
        </h3>
      </div>

      {/* Tabs */}
      <div className="dark:border-border dark:bg-muted flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === t.id
                ? "dark:bg-card bg-white text-primary shadow-sm"
                : "dark:text-muted-foreground dark:hover:text-foreground text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4 p-4">
        {activeTab === "general" && (
          <>
            <BilingualPair
              label={meta?.isDisplayOnly ? "Content text" : "Field label"}
              value={q.label}
              onChange={(label) => onUpdateField({ ...q, label })}
              requiredEn={q.type !== "divider"}
              disabled={disabled}
            />

            {!meta?.isDisplayOnly && (
              <>
                <BilingualPair
                  label="Description (optional)"
                  value={q.description ?? emptyBilingual()}
                  onChange={(description) => onUpdateField({ ...q, description })}
                  disabled={disabled}
                />

                {meta?.supportsPlaceholder && (
                  <BilingualPair
                    label="Placeholder (optional)"
                    value={q.placeholder ?? emptyBilingual()}
                    onChange={(placeholder) => onUpdateField({ ...q, placeholder })}
                    disabled={disabled}
                  />
                )}

                <BilingualPair
                  label="Help text (optional)"
                  value={q.helpText ?? emptyBilingual()}
                  onChange={(helpText) => onUpdateField({ ...q, helpText })}
                  disabled={disabled}
                />

                <label className="dark:text-foreground inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={q.required ?? false}
                    onChange={(e) => onUpdateField({ ...q, required: e.target.checked })}
                    disabled={disabled}
                    className="dark:border-border h-4 w-4 rounded border-slate-300"
                  />
                  Required field
                </label>
              </>
            )}

            {q.type === "rating" && (
              <>
                <BilingualPair
                  label="Short chart label (optional)"
                  value={q.short ?? emptyBilingual()}
                  onChange={(short) => onUpdateField({ ...q, short })}
                  disabled={disabled}
                />
                <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={q.inIndex !== false}
                    onChange={(e) => onUpdateField({ ...q, inIndex: e.target.checked })}
                    disabled={disabled}
                    className="dark:border-border h-4 w-4 rounded border-slate-300"
                  />
                  Include in satisfaction index
                </label>
              </>
            )}

            {q.type === "info_banner" && (
              <div className="flex flex-col gap-1.5">
                <label className="dark:text-foreground text-xs font-semibold text-slate-700">Banner style</label>
                <Select
                  value={q.variant ?? "info"}
                  onValueChange={(v) =>
                    onUpdateField({ ...q, variant: v as "info" | "warning" | "success" })
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Information (Blue)</SelectItem>
                    <SelectItem value="warning">Warning (Amber)</SelectItem>
                    <SelectItem value="success">Success (Green)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </>
        )}

        {activeTab === "options" && "options" in q && (
          <div className="flex flex-col gap-3">
            <span className="dark:text-foreground text-xs font-semibold text-slate-700">Choices</span>
            {(q.options ?? []).map((opt, oi) => (
              <div key={oi} className="dark:border-border dark:bg-muted flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex flex-1 flex-col gap-2">
                  <Input
                    value={opt.label.en}
                    onChange={(e) => {
                      const options = [...(q.options ?? [])];
                      options[oi] = { ...opt, label: { ...opt.label, en: e.target.value } };
                      onUpdateField({ ...q, options });
                    }}
                    placeholder="English label"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={opt.label.am}
                    onChange={(e) => {
                      const options = [...(q.options ?? [])];
                      options[oi] = { ...opt, label: { ...opt.label, am: e.target.value } };
                      onUpdateField({ ...q, options });
                    }}
                    placeholder="Amharic label"
                    className="h-8 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const options = (q.options ?? []).filter((_, idx) => idx !== oi);
                    onUpdateField({ ...q, options });
                  }}
                  className="dark:text-muted-foreground dark:hover:bg-red-950/60 dark:hover:text-red-300 mt-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="h-8 self-start text-xs"
              onClick={() =>
                onUpdateField({
                  ...q,
                  options: [...(q.options ?? []), { value: uid(), label: emptyBilingual() }],
                })
              }
            >
              <Plus className="mr-1 h-3 w-3" /> Add option
            </Button>
          </div>
        )}

        {activeTab === "options" && q.type === "department_rating" && (
          <div className="flex flex-col gap-3">
            <span className="dark:text-foreground text-xs font-semibold text-slate-700">Departments to rate</span>
            {q.items.map((item, ii) => (
              <div key={ii} className="dark:border-border dark:bg-muted flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex flex-1 flex-col gap-2">
                  <Input
                    value={item.label.en}
                    onChange={(e) => {
                      const items = [...q.items];
                      items[ii] = { ...item, label: { ...item.label, en: e.target.value } };
                      onUpdateField({ ...q, items });
                    }}
                    placeholder="English name"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={item.label.am}
                    onChange={(e) => {
                      const items = [...q.items];
                      items[ii] = { ...item, label: { ...item.label, am: e.target.value } };
                      onUpdateField({ ...q, items });
                    }}
                    placeholder="Amharic name"
                    className="h-8 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateField({ ...q, items: q.items.filter((_, idx) => idx !== ii) })}
                  className="dark:text-muted-foreground dark:hover:bg-red-950/60 dark:hover:text-red-300 mt-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="h-8 self-start text-xs"
              onClick={() =>
                onUpdateField({
                  ...q,
                  items: [...q.items, { key: uid(), label: emptyBilingual() }],
                })
              }
            >
              <Plus className="mr-1 h-3 w-3" /> Add department
            </Button>
            <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={q.allowNotUsed ?? false}
                onChange={(e) => onUpdateField({ ...q, allowNotUsed: e.target.checked })}
                className="dark:border-border h-4 w-4 rounded border-slate-300"
              />
              Allow &quot;Not used&quot; option
            </label>
          </div>
        )}

        {activeTab === "options" && q.type === "matrix" && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="dark:text-foreground text-xs font-semibold text-slate-700">Rows</span>
              {q.rows.map((r, ri) => (
                <div key={ri} className="flex items-center gap-2">
                  <Input
                    value={r.label.en}
                    onChange={(e) => {
                      const rows = [...q.rows];
                      rows[ri] = { ...r, label: { ...r.label, en: e.target.value } };
                      onUpdateField({ ...q, rows });
                    }}
                    placeholder="Row label (EN)"
                    className="h-8 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateField({ ...q, rows: q.rows.filter((_, idx) => idx !== ri) })}
                    className="dark:text-muted-foreground dark:hover:text-red-300 rounded p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="h-8 self-start text-xs"
                onClick={() => onUpdateField({ ...q, rows: [...q.rows, { key: uid(), label: emptyBilingual() }] })}
              >
                <Plus className="mr-1 h-3 w-3" /> Add row
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              <span className="dark:text-foreground text-xs font-semibold text-slate-700">Columns</span>
              {q.columns.map((c, ci) => (
                <div key={ci} className="flex items-center gap-2">
                  <Input
                    value={c.label.en}
                    onChange={(e) => {
                      const columns = [...q.columns];
                      columns[ci] = { ...c, label: { ...c.label, en: e.target.value } };
                      onUpdateField({ ...q, columns });
                    }}
                    placeholder="Column label (EN)"
                    className="h-8 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateField({ ...q, columns: q.columns.filter((_, idx) => idx !== ci) })}
                    className="dark:text-muted-foreground dark:hover:text-red-300 rounded p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="h-8 self-start text-xs"
                onClick={() => onUpdateField({ ...q, columns: [...q.columns, { value: uid(), label: emptyBilingual() }] })}
              >
                <Plus className="mr-1 h-3 w-3" /> Add column
              </Button>
            </div>
          </div>
        )}

        {activeTab === "options" && q.type === "repeater" && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Min records</label>
                <Input
                  type="number"
                  min={0}
                  value={q.minRecords ?? 1}
                  onChange={(e) => onUpdateField({ ...q, minRecords: Number(e.target.value) || 0 })}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Max records</label>
                <Input
                  type="number"
                  min={1}
                  value={q.maxRecords ?? 10}
                  onChange={(e) => onUpdateField({ ...q, maxRecords: Number(e.target.value) || 10 })}
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <span className="dark:text-foreground text-xs font-semibold text-slate-700">Nested fields</span>
            {q.children.map((ch, ci) => (
              <div key={ch.key} className="dark:border-border dark:bg-muted flex items-center gap-2 rounded border border-slate-200 bg-slate-50 p-2">
                <Input
                  value={ch.label.en}
                  onChange={(e) => {
                    const children = [...q.children];
                    children[ci] = { ...ch, label: { ...ch.label, en: e.target.value } };
                    onUpdateField({ ...q, children });
                  }}
                  placeholder="Field label (EN)"
                  className="h-8 text-xs"
                />
                <button
                  type="button"
                  onClick={() => onUpdateField({ ...q, children: q.children.filter((_, idx) => idx !== ci) })}
                  className="dark:text-muted-foreground dark:hover:text-red-300 rounded p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="h-8 self-start text-xs"
              onClick={() =>
                onUpdateField({
                  ...q,
                  children: [
                    ...q.children,
                    { key: uid(), type: "short_text", label: { en: "New field", am: "" }, required: false, width: "50" },
                  ],
                })
              }
            >
              <Plus className="mr-1 h-3 w-3" /> Add nested field
            </Button>
          </div>
        )}

        {activeTab === "data" && (
          <div className="flex flex-col gap-3">
            {q.type === "calculated" ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="dark:text-foreground text-xs font-semibold text-slate-700">Formula expression</label>
                  <Input
                    value={q.calculation?.formula ?? ""}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        calculation: { ...q.calculation, formula: e.target.value },
                      })
                    }
                    placeholder="e.g. quantity * unit_price or SUM(items.amount)"
                    className="h-9 font-mono text-xs"
                  />
                  <p className="dark:text-muted-foreground text-[11px] text-slate-500">
                    Supports +, -, *, /, SUM(), AVG(), MIN(), MAX(), ROUND(), IF(), DATEDIFF().
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="dark:text-foreground text-xs font-semibold text-slate-700">Display unit (optional)</label>
                  <Input
                    value={q.calculation?.unit ?? ""}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        calculation: { formula: q.calculation?.formula ?? "", unit: e.target.value },
                      })
                    }
                    placeholder="e.g. ETB or %"
                    className="h-8 text-xs"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="dark:text-foreground text-xs font-semibold text-slate-700">Option data source</label>
                  <Select
                    value={q.dataSource?.type ?? "manual"}
                    onValueChange={(v) =>
                      onUpdateField({
                        ...q,
                        dataSource: {
                          ...q.dataSource,
                          type: v as "manual" | "sectors" | "departments" | "complaint_categories",
                        },
                      })
                    }
                  >
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">Manual options</SelectItem>
                      <SelectItem value="sectors">Ministry Sectors (Top-level)</SelectItem>
                      <SelectItem value="departments">Departments (Child nodes)</SelectItem>
                      <SelectItem value="complaint_categories">Complaint Categories</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {q.dataSource?.type && q.dataSource.type !== "manual" && (
                  <div className="flex flex-col gap-1.5">
                    <label className="dark:text-foreground text-xs font-semibold text-slate-700">
                      Depends on parent field ID (for cascading)
                    </label>
                    <Input
                      value={q.dataSource.dependsOn ?? ""}
                      onChange={(e) =>
                        onUpdateField({
                          ...q,
                          dataSource: { ...q.dataSource!, dependsOn: e.target.value || undefined },
                        })
                      }
                      placeholder="e.g. sector_id"
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "validation" && (
          <div className="flex flex-col gap-3">
            {meta?.supportsTextValidation && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Min length</label>
                    <Input
                      type="number"
                      min={0}
                      value={q.validation?.minLength ?? ""}
                      onChange={(e) =>
                        onUpdateField({
                          ...q,
                          validation: {
                            ...q.validation,
                            minLength: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Max length</label>
                    <Input
                      type="number"
                      min={1}
                      value={q.validation?.maxLength ?? ("maxLength" in q ? q.maxLength : "") ?? ""}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : undefined;
                        onUpdateField({
                          ...q,
                          ...(q.type === "text" || q.type === "short_text" || q.type === "long_text" ? { maxLength: val } : {}),
                          validation: { ...q.validation, maxLength: val },
                        });
                      }}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Regex pattern (optional)</label>
                  <Input
                    value={q.validation?.pattern ?? ""}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        validation: { ...q.validation, pattern: e.target.value || undefined },
                      })
                    }
                    placeholder="e.g. ^[A-Z]{2}[0-9]+$"
                    className="h-8 font-mono text-xs"
                  />
                </div>
              </>
            )}

            {meta?.supportsNumberValidation && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Min value</label>
                  <Input
                    type="number"
                    value={q.validation?.min ?? ""}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        validation: {
                          ...q.validation,
                          min: e.target.value !== "" ? Number(e.target.value) : undefined,
                        },
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Max value</label>
                  <Input
                    type="number"
                    value={q.validation?.max ?? ""}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        validation: {
                          ...q.validation,
                          max: e.target.value !== "" ? Number(e.target.value) : undefined,
                        },
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            {meta?.supportsDateValidation && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Min date</label>
                    <Input
                      type="date"
                      value={q.validation?.minDate ?? ""}
                      onChange={(e) =>
                        onUpdateField({
                          ...q,
                          validation: { ...q.validation, minDate: e.target.value || undefined },
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Max date</label>
                    <Input
                      type="date"
                      value={q.validation?.maxDate ?? ""}
                      onChange={(e) =>
                        onUpdateField({
                          ...q,
                          validation: { ...q.validation, maxDate: e.target.value || undefined },
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={q.validation?.futureOnly ?? false}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        validation: { ...q.validation, futureOnly: e.target.checked, pastOnly: e.target.checked ? false : q.validation?.pastOnly },
                      })
                    }
                    className="dark:border-border h-4 w-4 rounded border-slate-300"
                  />
                  Future dates only
                </label>
                <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={q.validation?.pastOnly ?? false}
                    onChange={(e) =>
                      onUpdateField({
                        ...q,
                        validation: { ...q.validation, pastOnly: e.target.checked, futureOnly: e.target.checked ? false : q.validation?.futureOnly },
                      })
                    }
                    className="dark:border-border h-4 w-4 rounded border-slate-300"
                  />
                  Past dates only
                </label>
              </div>
            )}

            {!meta?.supportsTextValidation && !meta?.supportsNumberValidation && !meta?.supportsDateValidation && (
              <p className="dark:text-muted-foreground text-xs text-slate-500">
                Requiredness and type-specific format checks are enforced automatically on both frontend and backend.
              </p>
            )}
          </div>
        )}

        {activeTab === "appearance" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="dark:text-foreground text-xs font-semibold text-slate-700">Field width (desktop)</label>
              <Select
                value={q.width ?? "100"}
                onValueChange={(v) => onUpdateField({ ...q, width: v as FieldWidth })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">100% (Full width)</SelectItem>
                  <SelectItem value="75">75%</SelectItem>
                  <SelectItem value="66">66% (Two-thirds)</SelectItem>
                  <SelectItem value="50">50% (Half)</SelectItem>
                  <SelectItem value="33">33% (One-third)</SelectItem>
                  <SelectItem value="25">25% (Quarter)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="dark:text-foreground text-xs font-semibold text-slate-700">State</label>
              <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={q.readOnly ?? false}
                  onChange={(e) => onUpdateField({ ...q, readOnly: e.target.checked })}
                  className="dark:border-border h-4 w-4 rounded border-slate-300"
                />
                Read-only
              </label>
              <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={q.disabled ?? false}
                  onChange={(e) => onUpdateField({ ...q, disabled: e.target.checked })}
                  className="dark:border-border h-4 w-4 rounded border-slate-300"
                />
                Disabled
              </label>
              <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={q.hidden ?? false}
                  onChange={(e) => onUpdateField({ ...q, hidden: e.target.checked })}
                  className="dark:border-border h-4 w-4 rounded border-slate-300"
                />
                Hidden
              </label>
            </div>
          </div>
        )}

        {activeTab === "advanced" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="dark:text-foreground text-xs font-semibold text-slate-700">
                Stable Field ID (avoid changing on existing fields)
              </label>
              <Input
                value={q.key}
                onChange={(e) => onUpdateField({ ...q, key: e.target.value })}
                disabled={disabled}
                className="h-8 font-mono text-xs"
              />
            </div>

            <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={q.includeInAnalytics !== false}
                onChange={(e) => onUpdateField({ ...q, includeInAnalytics: e.target.checked })}
                className="dark:border-border h-4 w-4 rounded border-slate-300"
              />
              Include in analytics
            </label>

            <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={q.includeInExport !== false}
                onChange={(e) => onUpdateField({ ...q, includeInExport: e.target.checked })}
                className="dark:border-border h-4 w-4 rounded border-slate-300"
              />
              Include in exports
            </label>

            <label className="dark:text-foreground inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={q.sensitive ?? false}
                onChange={(e) => onUpdateField({ ...q, sensitive: e.target.checked })}
                className="dark:border-border h-4 w-4 rounded border-slate-300"
              />
              Mark as sensitive data
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
