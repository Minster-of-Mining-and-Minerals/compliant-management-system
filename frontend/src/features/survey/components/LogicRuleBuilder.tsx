"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  ConditionNode,
  CrossFieldRule,
  LogicAction,
  LogicOperator,
  LogicRule,
  SurveyDefinition,
} from "@/redux/types/survey";

const uid = () => `rule_${Math.random().toString(36).slice(2, 8)}`;

const OPERATORS: { value: LogicOperator; label: string }[] = [
  { value: "equals", label: "Equals" },
  { value: "not_equals", label: "Does not equal" },
  { value: "gt", label: "Greater than" },
  { value: "gte", label: "Greater or equal" },
  { value: "lt", label: "Less than" },
  { value: "lte", label: "Less or equal" },
  { value: "contains", label: "Contains" },
  { value: "not_contains", label: "Does not contain" },
  { value: "starts_with", label: "Starts with" },
  { value: "ends_with", label: "Ends with" },
  { value: "is_empty", label: "Is empty" },
  { value: "is_not_empty", label: "Is not empty" },
  { value: "is_selected", label: "Is selected" },
  { value: "is_not_selected", label: "Is not selected" },
];

const ACTIONS: { value: LogicAction["type"]; label: string; needsSection?: boolean; needsValue?: boolean }[] = [
  { value: "show_field", label: "Show field" },
  { value: "hide_field", label: "Hide field" },
  { value: "show_section", label: "Show section", needsSection: true },
  { value: "hide_section", label: "Hide section", needsSection: true },
  { value: "make_required", label: "Make field required" },
  { value: "make_optional", label: "Make field optional" },
  { value: "enable_field", label: "Enable field" },
  { value: "disable_field", label: "Disable field" },
  { value: "set_value", label: "Set field value", needsValue: true },
  { value: "skip_to_section", label: "Skip to section", needsSection: true },
  { value: "end_form", label: "End form" },
];

interface LogicRuleBuilderProps {
  open: boolean;
  onClose: () => void;
  definition: SurveyDefinition;
  onUpdateRules: (logicRules: LogicRule[], crossFieldRules: CrossFieldRule[]) => void;
}

export default function LogicRuleBuilder({
  open,
  onClose,
  definition,
  onUpdateRules,
}: LogicRuleBuilderProps) {
  const logicRules = definition.logicRules ?? [];
  const crossRules = definition.crossFieldRules ?? [];

  const allFields = definition.sections.flatMap((s) =>
    s.questions.map((q) => ({ key: q.key, label: q.label.en || q.key })),
  );
  const allSections = definition.sections.map((s) => ({
    key: s.key,
    label: s.title.en || s.key,
  }));

  const addLogicRule = () => {
    const firstField = allFields[0]?.key ?? "";
    const secondField = allFields[1]?.key ?? firstField;
    const next: LogicRule = {
      id: uid(),
      enabled: true,
      when: {
        combinator: "AND",
        conditions: [{ field: firstField, operator: "equals", value: "" }],
      },
      then: [{ type: "show_field", target: secondField }],
    };
    onUpdateRules([...logicRules, next], crossRules);
  };

  const updateRule = (idx: number, updated: LogicRule) => {
    const next = [...logicRules];
    next[idx] = updated;
    onUpdateRules(next, crossRules);
  };

  const addCrossRule = () => {
    const firstField = allFields[0]?.key ?? "";
    const secondField = allFields[1]?.key ?? firstField;
    const next: CrossFieldRule = {
      id: uid(),
      targetField: secondField,
      operator: "gte",
      sourceField: firstField,
      message: { en: "Value does not match required comparison.", am: "" },
    };
    onUpdateRules(logicRules, [...crossRules, next]);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Conditional Logic &amp; Cross-Field Rules</DialogTitle>
          <DialogDescription>
            Define IF / THEN rules to show, hide, require, or skip fields/sections dynamically, and cross-field validations enforced on both frontend and backend.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-6 py-2">
          {/* Conditional Logic Rules */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="dark:text-foreground text-sm font-bold text-slate-900">Conditional Rules</h3>
              <Button type="button" variant="outline" onClick={addLogicRule} className="h-8 text-xs">
                <Plus className="mr-1 h-3.5 w-3.5" /> Add rule
              </Button>
            </div>

            {logicRules.length === 0 && (
              <p className="dark:border-border dark:text-muted-foreground rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                No conditional rules yet. Click &quot;Add rule&quot; to create one.
              </p>
            )}

            {logicRules.map((rule, ri) => {
              const conds = rule.when.conditions ?? [];
              const actions = rule.then ?? [];
              return (
                <div key={rule.id} className="dark:border-border dark:bg-muted flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="dark:text-foreground text-xs font-bold text-slate-700">Rule #{ri + 1}</span>
                      <Select
                        value={rule.when.combinator ?? "AND"}
                        onValueChange={(v) =>
                          updateRule(ri, {
                            ...rule,
                            when: { ...rule.when, combinator: v as "AND" | "OR" },
                          })
                        }
                      >
                        <SelectTrigger className="dark:bg-card h-7 w-28 bg-white text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="AND">Match ALL (AND)</SelectItem>
                          <SelectItem value="OR">Match ANY (OR)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateRules(logicRules.filter((_, idx) => idx !== ri), crossRules)}
                      className="dark:text-muted-foreground dark:hover:bg-red-950/60 dark:hover:text-red-300 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Conditions */}
                  <div className="flex flex-col gap-2">
                    <span className="dark:text-muted-foreground text-[11px] font-semibold uppercase text-slate-500">IF</span>
                    {conds.map((c: ConditionNode, ci: number) => (
                      <div key={ci} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <Select
                            value={c.field ?? ""}
                            onValueChange={(v) => {
                              const nextC = [...conds];
                              nextC[ci] = { ...c, field: v };
                              updateRule(ri, { ...rule, when: { ...rule.when, conditions: nextC } });
                            }}
                          >
                            <SelectTrigger className="dark:bg-card h-8 bg-white text-xs">
                              <SelectValue placeholder="Field" />
                            </SelectTrigger>
                            <SelectContent>
                              {allFields.map((f) => (
                                <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="sm:col-span-4">
                          <Select
                            value={c.operator ?? "equals"}
                            onValueChange={(v) => {
                              const nextC = [...conds];
                              nextC[ci] = { ...c, operator: v as LogicOperator };
                              updateRule(ri, { ...rule, when: { ...rule.when, conditions: nextC } });
                            }}
                          >
                            <SelectTrigger className="dark:bg-card h-8 bg-white text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {OPERATORS.map((op) => (
                                <SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center gap-1 sm:col-span-4">
                          <Input
                            value={String(c.value ?? "")}
                            onChange={(e) => {
                              const nextC = [...conds];
                              nextC[ci] = { ...c, value: e.target.value };
                              updateRule(ri, { ...rule, when: { ...rule.when, conditions: nextC } });
                            }}
                            placeholder="Value"
                            disabled={c.operator === "is_empty" || c.operator === "is_not_empty"}
                            className="dark:bg-card h-8 bg-white text-xs"
                          />
                          {conds.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextC = conds.filter((_, idx) => idx !== ci);
                                updateRule(ri, { ...rule, when: { ...rule.when, conditions: nextC } });
                              }}
                              className="dark:text-muted-foreground dark:hover:text-red-300 rounded p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        updateRule(ri, {
                          ...rule,
                          when: {
                            ...rule.when,
                            conditions: [...conds, { field: allFields[0]?.key ?? "", operator: "equals", value: "" }],
                          },
                        })
                      }
                      className="h-7 self-start text-xs text-primary"
                    >
                      + Add condition
                    </Button>
                  </div>

                  {/* Actions */}
                  <div className="dark:border-border flex flex-col gap-2 border-t border-slate-200 pt-2">
                    <span className="dark:text-muted-foreground text-[11px] font-semibold uppercase text-slate-500">THEN</span>
                    {actions.map((act, ai) => {
                      const actMeta = ACTIONS.find((a) => a.value === act.type);
                      const targets = actMeta?.needsSection ? allSections : allFields;
                      return (
                        <div key={ai} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <div className="sm:col-span-5">
                            <Select
                              value={act.type}
                              onValueChange={(v) => {
                                const nextA = [...actions];
                                nextA[ai] = { ...act, type: v as LogicAction["type"] };
                                updateRule(ri, { ...rule, then: nextA });
                              }}
                            >
                              <SelectTrigger className="dark:bg-card h-8 bg-white text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ACTIONS.map((a) => (
                                  <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          {act.type !== "end_form" && (
                            <div className="sm:col-span-5">
                              <Select
                                value={act.target ?? ""}
                                onValueChange={(v) => {
                                  const nextA = [...actions];
                                  nextA[ai] = { ...act, target: v };
                                  updateRule(ri, { ...rule, then: nextA });
                                }}
                              >
                                <SelectTrigger className="dark:bg-card h-8 bg-white text-xs">
                                  <SelectValue placeholder="Target" />
                                </SelectTrigger>
                                <SelectContent>
                                  {targets.map((t) => (
                                    <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                          <div className="flex items-center justify-end sm:col-span-2">
                            {actions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => updateRule(ri, { ...rule, then: actions.filter((_, idx) => idx !== ai) })}
                                className="dark:text-muted-foreground dark:hover:text-red-300 rounded p-1 text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Cross-field Validation Rules */}
          <section className="dark:border-border flex flex-col gap-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="dark:text-foreground text-sm font-bold text-slate-900">Cross-Field Validation Rules</h3>
              <Button type="button" variant="outline" onClick={addCrossRule} className="h-8 text-xs">
                <Plus className="mr-1 h-3.5 w-3.5" /> Add cross-field rule
              </Button>
            </div>
            {crossRules.map((cr, ci) => (
              <div key={cr.id} className="dark:border-border dark:bg-muted grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <Select
                    value={cr.targetField}
                    onValueChange={(v) => {
                      const next = [...crossRules];
                      next[ci] = { ...cr, targetField: v };
                      onUpdateRules(logicRules, next);
                    }}
                  >
                    <SelectTrigger className="dark:bg-card h-8 bg-white text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {allFields.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-3">
                  <Select
                    value={cr.operator}
                    onValueChange={(v) => {
                      const next = [...crossRules];
                      next[ci] = { ...cr, operator: v as CrossFieldRule["operator"] };
                      onUpdateRules(logicRules, next);
                    }}
                  >
                    <SelectTrigger className="dark:bg-card h-8 bg-white text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gt">Greater than</SelectItem>
                      <SelectItem value="gte">Greater or equal</SelectItem>
                      <SelectItem value="lt">Less than</SelectItem>
                      <SelectItem value="lte">Less or equal</SelectItem>
                      <SelectItem value="eq">Must equal</SelectItem>
                      <SelectItem value="neq">Must not equal</SelectItem>
                      <SelectItem value="after_date">After date</SelectItem>
                      <SelectItem value="before_date">Before date</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-3">
                  <Select
                    value={cr.sourceField}
                    onValueChange={(v) => {
                      const next = [...crossRules];
                      next[ci] = { ...cr, sourceField: v };
                      onUpdateRules(logicRules, next);
                    }}
                  >
                    <SelectTrigger className="dark:bg-card h-8 bg-white text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {allFields.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-1 sm:col-span-3">
                  <Input
                    value={cr.message?.en ?? ""}
                    onChange={(e) => {
                      const next = [...crossRules];
                      next[ci] = { ...cr, message: { en: e.target.value, am: cr.message?.am ?? "" } };
                      onUpdateRules(logicRules, next);
                    }}
                    placeholder="Error message"
                    className="dark:bg-card h-8 bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateRules(logicRules, crossRules.filter((_, idx) => idx !== ci))}
                    className="dark:text-muted-foreground dark:hover:text-red-300 rounded p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
