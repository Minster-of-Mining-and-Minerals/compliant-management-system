"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  GripVertical,
  History,
  Info,
  Monitor,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  useGetSurveyDefinitionQuery,
  useListSurveysQuery,
  useUpdateSurveyDefinitionMutation,
} from "@/redux/api/surveyApi";
import { StartAcceptingDialog } from "../components/dashboard/AcceptResponsesDialogs";
import { getCollectionStatus, getOpenRound } from "../components/dashboard/formHelpers";
import type {
  Bilingual,
  FieldType,
  FieldWidth,
  SurveyDefinition,
  SurveyQuestion,
  SurveySection,
} from "@/redux/types/survey";
import {
  createDefaultField,
  FIELD_CATEGORIES,
  FIELD_LIST,
  getFieldMeta,
} from "../fields/fieldRegistry";
import DynamicFormRenderer from "../components/DynamicFormRenderer";
import FieldPropertiesPanel from "../components/FieldPropertiesPanel";
import FormSettingsDialog from "../components/FormSettingsDialog";
import LogicRuleBuilder from "../components/LogicRuleBuilder";
import VersionHistoryDialog from "../components/VersionHistoryDialog";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const uid = () => `sec_${Math.random().toString(36).slice(2, 8)}`;
const cloneUid = () => `fld_${Math.random().toString(36).slice(2, 8)}`;
const emptyBilingual = (): Bilingual => ({ en: "", am: "" });

const WIDTH_SPAN: Record<FieldWidth, string> = {
  "25": "md:col-span-3",
  "33": "md:col-span-4",
  "50": "md:col-span-6",
  "66": "md:col-span-8",
  "75": "md:col-span-9",
  "100": "md:col-span-12",
};

function moveItem<T>(arr: T[], from: number, to: number): T[] {
  const copy = [...arr];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

/* ------------------------------------------------------------------ */
/*  Client-side validation                                             */
/* ------------------------------------------------------------------ */

interface ValidationResult {
  valid: boolean;
  sectionErrors: Record<number, string>;
  questionErrors: Record<string, string>;
  firstBadSection?: number;
}

function validateDefinition(def: SurveyDefinition): ValidationResult {
  const sectionErrors: Record<number, string> = {};
  const questionErrors: Record<string, string> = {};
  let firstBadSection: number | undefined;

  if (!def.sections.length) {
    return { valid: false, sectionErrors: { 0: "Add at least one section." }, questionErrors };
  }

  def.sections.forEach((sec, si) => {
    const msgs: string[] = [];
    if (!sec.title.en.trim()) msgs.push("Section English title is required.");
    if (!sec.questions.length) msgs.push("Add at least one field to this section.");
    if (msgs.length) {
      sectionErrors[si] = msgs.join(" ");
      if (firstBadSection === undefined) firstBadSection = si;
    }

    sec.questions.forEach((q, qi) => {
      const qId = `${si}-${qi}`;
      const qMsgs: string[] = [];
      if (q.type !== "divider" && !q.label.en.trim()) {
        qMsgs.push("English label is required.");
      }
      if ("options" in q && Array.isArray(q.options)) {
        if (q.options.length < 2) qMsgs.push("Add at least 2 options.");
        else if (q.options.some((o) => !o.label.en.trim())) qMsgs.push("All options need an English label.");
      }
      if (q.type === "department_rating") {
        if (q.items.length < 1) qMsgs.push("Add at least 1 department.");
        else if (q.items.some((it) => !it.label.en.trim())) qMsgs.push("All items need an English label.");
      }
      if (q.type === "matrix") {
        if (!q.rows.length || !q.columns.length) qMsgs.push("Matrix needs at least 1 row and 1 column.");
      }
      if (qMsgs.length) {
        questionErrors[qId] = qMsgs.join(" ");
        if (firstBadSection === undefined) firstBadSection = si;
      }
    });
  });

  const valid = Object.keys(sectionErrors).length === 0 && Object.keys(questionErrors).length === 0;
  return { valid, sectionErrors, questionErrors, firstBadSection };
}

/* ------------------------------------------------------------------ */
/*  Drag payload type                                                  */
/* ------------------------------------------------------------------ */

type DragPayload =
  | { kind: "new"; fieldType: FieldType }
  | { kind: "move-field"; fromSection: number; fromIndex: number }
  | { kind: "move-section"; fromSection: number };

/* ------------------------------------------------------------------ */
/*  Main 3-Panel Form Builder                                          */
/* ------------------------------------------------------------------ */

/** A locally auto-saved draft of this form, if any (browser only). */
const readSavedDraft = (key: string): SurveyDefinition | null => {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as SurveyDefinition) : null;
  } catch {
    return null;
  }
};

export default function SurveyDefinitionEditor({ surveyId }: { surveyId: string }) {
  const { data, isLoading, isError, refetch } = useGetSurveyDefinitionQuery(surveyId);
  const { data: allSurveys = [] } = useListSurveysQuery();
  const [updateDefinition, { isLoading: saving }] = useUpdateSurveyDefinitionMutation();
  const [startAcceptingAfterPublish, setStartAcceptingAfterPublish] = useState(false);

  const currentSurvey = allSurveys.find((s) => s.survey_id === surveyId);
  const openRound = currentSurvey ? getOpenRound(currentSurvey) : undefined;
  const isAccepting = currentSurvey ? ["accepting", "scheduled"].includes(getCollectionStatus(currentSurvey)) : false;

  const [definition, setDefinition] = useState<SurveyDefinition | null>(null);
  const [history, setHistory] = useState<SurveyDefinition[]>([]);
  const [future, setFuture] = useState<SurveyDefinition[]>([]);
  const [dirty, setDirty] = useState(false);

  // Selection & UI state
  const [selectedSectionIdx, setSelectedSectionIdx] = useState<number>(0);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<number, boolean>>({});
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [librarySearch, setLibrarySearch] = useState("");
  const [scaleOpen, setScaleOpen] = useState(false);
  const [logicOpen, setLogicOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [draftAvailable, setDraftAvailable] = useState<SurveyDefinition | null>(null);

  const draftStorageKey = `survey_builder_draft_${surveyId}`;

  // Preview state
  const [previewMode, setPreviewMode] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [previewLocale, setPreviewLocale] = useState<"en" | "am">("en");

  // Validation errors
  const [sectionErrors, setSectionErrors] = useState<Record<number, string>>({});
  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});

  // Seed the editor whenever a new definition arrives from the API (first load,
  // after publish or restore). Done while rendering rather than in an effect, so the
  // editor never shows a frame of the previous form (React's "adjusting state when
  // a prop changes" pattern).
  const [seededFrom, setSeededFrom] = useState<typeof data>(undefined);
  if (data?.definition && data !== seededFrom) {
    setSeededFrom(data);
    setDefinition(structuredClone(data.definition));
    setHistory([]);
    setFuture([]);
    setDirty(false);
    setSectionErrors({});
    setQuestionErrors({});
    setSelectedSectionIdx(0);
    setSelectedFieldKey(data.definition.sections[0]?.questions[0]?.key ?? null);
    setDraftAvailable(readSavedDraft(draftStorageKey));
  }

  // Debounced draft auto-save while dirty
  useEffect(() => {
    if (!dirty || !definition) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(definition));
      } catch {
        // ignore quota errors
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [dirty, definition, draftStorageKey]);

  // Unsaved changes browser warning
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // Mutate definition with Undo/Redo history
  const commit = useCallback(
    (fn: (prev: SurveyDefinition) => SurveyDefinition) => {
      setDefinition((prev) => {
        if (!prev) return prev;
        const next = fn(prev);
        setHistory((h) => [...h.slice(-29), structuredClone(prev)]);
        setFuture([]);
        return next;
      });
      setDirty(true);
      setSectionErrors({});
      setQuestionErrors({});
    },
    [],
  );

  const handleUndo = () => {
    if (!history.length || !definition) return;
    const previous = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [structuredClone(definition), ...f]);
    setDefinition(previous);
    setDirty(true);
  };

  const handleRedo = () => {
    if (!future.length || !definition) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, structuredClone(definition)]);
    setDefinition(next);
    setDirty(true);
  };

  /* ---------------- Section & Field Mutations ---------------- */

  const addFieldToSection = (fieldType: FieldType, sectionIndex: number, insertIndex?: number) => {
    const field = createDefaultField(fieldType);
    commit((d) => {
      const sections = [...d.sections];
      const target = sections[sectionIndex] ?? sections[0];
      if (!target) return d;
      const questions = [...target.questions];
      if (insertIndex !== undefined) questions.splice(insertIndex, 0, field);
      else questions.push(field);
      sections[sectionIndex] = { ...target, questions };
      return { ...d, sections };
    });
    setSelectedSectionIdx(sectionIndex);
    setSelectedFieldKey(field.key);
    setCollapsedSections((p) => ({ ...p, [sectionIndex]: false }));
  };

  const duplicateField = (si: number, qi: number) => {
    const orig = definition?.sections[si]?.questions[qi];
    if (!orig) return;
    const copy: SurveyQuestion = {
      ...structuredClone(orig),
      key: cloneUid(),
      label: { en: `${orig.label.en} (Copy)`, am: orig.label.am },
    };
    commit((d) => {
      const sections = [...d.sections];
      const questions = [...sections[si].questions];
      questions.splice(qi + 1, 0, copy);
      sections[si] = { ...sections[si], questions };
      return { ...d, sections };
    });
    setSelectedSectionIdx(si);
    setSelectedFieldKey(copy.key);
  };

  const removeField = (si: number, qi: number) => {
    const removedKey = definition?.sections[si]?.questions[qi]?.key;
    commit((d) => {
      const sections = [...d.sections];
      sections[si] = {
        ...sections[si],
        questions: sections[si].questions.filter((_, idx) => idx !== qi),
      };
      return { ...d, sections };
    });
    if (selectedFieldKey === removedKey) setSelectedFieldKey(null);
    setConfirmDelete(null);
  };

  const moveField = (fromSi: number, fromQi: number, toSi: number, toQi: number) => {
    commit((d) => {
      const sections = structuredClone(d.sections);
      const [moved] = sections[fromSi].questions.splice(fromQi, 1);
      if (!moved) return d;
      const adjustedTo = fromSi === toSi && fromQi < toQi ? Math.max(0, toQi - 1) : toQi;
      sections[toSi].questions.splice(adjustedTo, 0, moved);
      return { ...d, sections };
    });
    setSelectedSectionIdx(toSi);
  };

  const addSection = () => {
    const nextIdx = definition?.sections.length ?? 0;
    const sec: SurveySection = {
      key: uid(),
      title: { en: `Section ${nextIdx + 1}`, am: "" },
      questions: [],
    };
    commit((d) => ({ ...d, sections: [...d.sections, sec] }));
    setSelectedSectionIdx(nextIdx);
    setSelectedFieldKey(null);
  };

  const duplicateSection = (si: number) => {
    const orig = definition?.sections[si];
    if (!orig) return;
    const copy: SurveySection = {
      ...structuredClone(orig),
      key: uid(),
      title: { en: `${orig.title.en} (Copy)`, am: orig.title.am },
      questions: orig.questions.map((q) => ({ ...structuredClone(q), key: cloneUid() })),
    };
    commit((d) => {
      const sections = [...d.sections];
      sections.splice(si + 1, 0, copy);
      return { ...d, sections };
    });
    setSelectedSectionIdx(si + 1);
    setSelectedFieldKey(null);
  };

  const removeSection = (si: number) => {
    commit((d) => ({ ...d, sections: d.sections.filter((_, i) => i !== si) }));
    setSelectedSectionIdx(Math.max(0, si - 1));
    setSelectedFieldKey(null);
    setConfirmDelete(null);
  };

  const moveSection = (si: number, dir: -1 | 1) => {
    const target = si + dir;
    if (!definition || target < 0 || target >= definition.sections.length) return;
    commit((d) => ({ ...d, sections: moveItem(d.sections, si, target) }));
    setSelectedSectionIdx(target);
  };

  /* ---------------- Selected objects for Properties Panel ---------------- */

  const selectedSection = definition?.sections[selectedSectionIdx] ?? null;
  const selectedField = useMemo(() => {
    if (!definition || !selectedFieldKey) return null;
    for (const sec of definition.sections) {
      const found = sec.questions.find((q) => q.key === selectedFieldKey);
      if (found) return found;
    }
    return null;
  }, [definition, selectedFieldKey]);

  const updateSelectedField = (updated: SurveyQuestion) => {
    commit((d) => ({
      ...d,
      sections: d.sections.map((sec) => ({
        ...sec,
        questions: sec.questions.map((q) => (q.key === selectedFieldKey ? updated : q)),
      })),
    }));
    if (updated.key !== selectedFieldKey) setSelectedFieldKey(updated.key);
  };

  const updateSelectedSection = (updated: SurveySection) => {
    commit((d) => ({
      ...d,
      sections: d.sections.map((sec, idx) => (idx === selectedSectionIdx ? updated : sec)),
    }));
  };

  /* ---------------- Save & Discard ---------------- */

  const handleDiscard = () => {
    if (!data?.definition) return;
    setDefinition(structuredClone(data.definition));
    setHistory([]);
    setFuture([]);
    setDirty(false);
    setSectionErrors({});
    setQuestionErrors({});
    localStorage.removeItem(draftStorageKey);
    toast.info("Unsaved changes discarded.");
  };

  const handleSaveDraft = () => {
    if (!definition) return;
    try {
      localStorage.setItem(draftStorageKey, JSON.stringify(definition));
      toast.success("Draft saved locally.");
    } catch {
      toast.error("Could not save draft.");
    }
  };

  const handleSave = async (andStartCollecting = false) => {
    if (!definition) return;
    const validation = validateDefinition(definition);
    if (!validation.valid) {
      setSectionErrors(validation.sectionErrors);
      setQuestionErrors(validation.questionErrors);
      if (validation.firstBadSection !== undefined) {
        setCollapsedSections((p) => ({ ...p, [validation.firstBadSection!]: false }));
      }
      toast.error("Please fix the highlighted fields before publishing.");
      return;
    }

    try {
      const payload: SurveyDefinition = {
        ...definition,
        schemaVersion: definition.schemaVersion ?? 2,
      };
      const result = await updateDefinition({ surveyId, definition: payload }).unwrap();
      // An open round keeps the version it started with, so say when changes take effect
      toast.success(
        openRound
          ? `Published as version ${result.version_number}. The open round “${openRound.name}” keeps its current questions; the new version applies from the next round.`
          : `Published as version ${result.version_number}`,
      );
      setDirty(false);
      setHistory([]);
      setFuture([]);
      localStorage.removeItem(draftStorageKey);
      setDraftAvailable(null);
      if (andStartCollecting) setStartAcceptingAfterPublish(true);
    } catch (err) {
      toast.error(
        (err as { data?: { message?: string } })?.data?.message ||
          "Could not publish the form definition",
      );
    }
  };

  /* ---------------- Drag & Drop handlers ---------------- */

  const onDragStart = (e: React.DragEvent, payload: DragPayload) => {
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
  };

  const parseDrag = (e: React.DragEvent): DragPayload | null => {
    try {
      const raw = e.dataTransfer.getData("application/json");
      return raw ? (JSON.parse(raw) as DragPayload) : null;
    } catch {
      return null;
    }
  };

  /* ---------------- Filtered Field Library ---------------- */

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return FIELD_LIST.filter(
      (f) =>
        !q ||
        f.label.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q),
    );
  }, [librarySearch]);

  /* ---------------- Loading / Error ---------------- */

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-6">
        <div className="dark:bg-accent h-10 w-64 animate-pulse rounded bg-slate-200" />
        <div className="dark:border-border dark:bg-card h-[520px] animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (isError || !data || !definition) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-6">
        <div className="dark:border-border dark:bg-card flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-center">
          <AlertTriangle className="dark:text-amber-300 h-8 w-8 text-amber-500" />
          <p className="dark:text-foreground font-semibold text-slate-900">Could not load the form definition.</p>
          <Button type="button" variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  /* ---------------- Render ---------------- */

  return (
    <div className="dark:bg-muted flex min-h-[calc(100vh-4rem)] flex-col bg-slate-50">
      {/* Top Toolbar */}
      <header className="dark:border-border dark:bg-card sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/survey-admin"
            className="dark:border-border dark:text-foreground dark:hover:bg-accent inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Surveys
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="dark:text-foreground text-base font-bold text-slate-900 sm:text-lg">{data.title}</h1>
              <span className="dark:bg-muted dark:text-muted-foreground rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                v{data.latest_version}
              </span>
              {dirty && (
                <span className="dark:bg-amber-950/60 dark:text-amber-300 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  Unsaved
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleUndo}
            disabled={!history.length || saving}
            className="h-9 px-2.5"
            title="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleRedo}
            disabled={!future.length || saving}
            className="h-9 px-2.5"
            title="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setLogicOpen(true)}
            className="h-9 text-xs"
          >
            <GitBranch className="mr-1.5 h-3.5 w-3.5" />
            Logic ({(definition.logicRules?.length ?? 0) + (definition.crossFieldRules?.length ?? 0)})
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setSettingsOpen(true)}
            className="h-9 text-xs"
            title="Form Settings & Appearance"
          >
            <Settings className="mr-1.5 h-3.5 w-3.5" />
            Settings
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setHistoryOpen(true)}
            className="h-9 text-xs"
            title="Version History"
          >
            <History className="mr-1.5 h-3.5 w-3.5" />
            History
          </Button>

          <Button
            type="button"
            variant={previewMode ? "default" : "outline"}
            onClick={() => setPreviewMode((p) => !p)}
            className="h-9 text-xs"
          >
            {previewMode ? <EyeOff className="mr-1.5 h-4 w-4" /> : <Eye className="mr-1.5 h-4 w-4" />}
            {previewMode ? "Back to Editor" : "Preview"}
          </Button>

          {dirty && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleSaveDraft}
                disabled={saving}
                className="h-9 text-xs"
              >
                Save draft
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleDiscard}
                disabled={saving}
                className="h-9 text-xs"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Discard
              </Button>
            </>
          )}

          <Button
            type="button"
            onClick={() => handleSave(false)}
            disabled={saving || !dirty}
            className="h-9 bg-primary text-xs text-primary-foreground hover:bg-primary/90"
          >
            <Save className="mr-1.5 h-4 w-4" />
            {saving ? "Publishing..." : "Publish"}
          </Button>

          {!isAccepting && currentSurvey && (
            <Button
              type="button"
              variant="outline"
              onClick={() => (dirty ? handleSave(true) : setStartAcceptingAfterPublish(true))}
              disabled={saving}
              className="dark:border-emerald-400/40 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950/60 h-9 border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              {dirty ? "Publish & accept responses" : "Accept responses"}
            </Button>
          )}
        </div>
      </header>

      {openRound && dirty && (
        <div
          role="status"
          className="mx-4 mt-3 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:mx-6 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Round <strong>“{openRound.name}”</strong> is open and keeps its current questions. Changes you publish
            apply from the <strong>next round</strong> — close this round and start a new one when you want people
            to see them.
          </span>
        </div>
      )}

      {/* Live Preview Mode */}
      {previewMode ? (
        <div className="flex flex-1 flex-col items-center gap-4 p-4 sm:p-6">
          <div className="dark:border-border dark:bg-card flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 shadow-xs">
            <div className="dark:border-border flex items-center gap-1 border-r border-slate-200 pr-3">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={cn("rounded p-1.5", previewDevice === "desktop" ? "bg-primary/10 text-primary" : "dark:text-muted-foreground text-slate-500")}
                title="Desktop"
              >
                <Monitor className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("tablet")}
                className={cn("rounded p-1.5", previewDevice === "tablet" ? "bg-primary/10 text-primary" : "dark:text-muted-foreground text-slate-500")}
                title="Tablet"
              >
                <Tablet className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={cn("rounded p-1.5", previewDevice === "mobile" ? "bg-primary/10 text-primary" : "dark:text-muted-foreground text-slate-500")}
                title="Mobile"
              >
                <Smartphone className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              {(["en", "am"] as const).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setPreviewLocale(loc)}
                  className={cn(
                    "rounded px-2.5 py-1 text-xs font-semibold uppercase",
                    previewLocale === loc ? "bg-primary text-primary-foreground" : "dark:text-muted-foreground dark:hover:bg-accent text-slate-600 hover:bg-slate-100",
                  )}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div
            className={cn(
              "w-full transition-all",
              previewDevice === "mobile"
                ? "max-w-[390px]"
                : previewDevice === "tablet"
                  ? "max-w-[768px]"
                  : "max-w-3xl",
            )}
          >
            <DynamicFormRenderer
              definition={definition}
              locale={previewLocale}
              title={previewLocale === "am" ? data.title_am || data.title : data.title}
              isPreview
            />
          </div>
        </div>
      ) : (
        /* Three-Panel Visual Builder */
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
          {/* LEFT PANEL: Field Library */}
          <aside className="dark:border-border dark:bg-card flex flex-col border-b border-slate-200 bg-white lg:col-span-3 lg:border-b-0 lg:border-r">
            <div className="dark:border-border border-b border-slate-200 p-3">
              <h2 className="dark:text-muted-foreground mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                Field Library
              </h2>
              <div className="relative">
                <Search className="dark:text-muted-foreground absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Search fields..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3 lg:max-h-[calc(100vh-9rem)]">
              {FIELD_CATEGORIES.map((cat) => {
                const items = filteredLibrary.filter((f) => f.category === cat.id);
                if (!items.length) return null;
                return (
                  <div key={cat.id} className="flex flex-col gap-1.5">
                    <span className="dark:text-muted-foreground text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {cat.label}
                    </span>
                    <div className="grid grid-cols-1 gap-1.5">
                      {items.map((field) => {
                        const Icon = field.icon;
                        return (
                          <button
                            key={field.type}
                            type="button"
                            draggable
                            onDragStart={(e) =>
                              onDragStart(e, { kind: "new", fieldType: field.type })
                            }
                            onClick={() => addFieldToSection(field.type, selectedSectionIdx)}
                            className="dark:border-border dark:bg-card flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-2 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
                          >
                            <span className="dark:bg-muted dark:text-muted-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="dark:text-foreground truncate text-xs font-semibold text-slate-800">
                                {field.label}
                              </div>
                              <div className="dark:text-muted-foreground truncate text-[11px] text-slate-500">
                                {field.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* CENTER PANEL: Form Canvas */}
          <main className="flex flex-col gap-4 overflow-y-auto p-4 lg:col-span-6 lg:max-h-[calc(100vh-5rem)]">
            {draftAvailable && !dirty && (
              <div className="dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-300 flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span>An auto-saved local draft was found.</span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      localStorage.removeItem(draftStorageKey);
                      setDraftAvailable(null);
                    }}
                    className="dark:bg-card h-7 bg-white text-xs"
                  >
                    Dismiss
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setDefinition(draftAvailable);
                      setDirty(true);
                      setDraftAvailable(null);
                      toast.success("Draft recovered.");
                    }}
                    className="h-7 bg-primary text-xs text-primary-foreground"
                  >
                    Recover draft
                  </Button>
                </div>
              </div>
            )}
            <div className="dark:border-border dark:bg-card dark:text-muted-foreground flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                Click or drag fields from the left library into any section. Publishing creates a new immutable version.
                {openRound && (
                  <> Note: Round <strong>{openRound.name}</strong> is currently open and will continue using its originally assigned version.</>
                )}
              </span>
            </div>

            {definition.sections.map((section, si) => {
              const isSecSelected = selectedSectionIdx === si && !selectedFieldKey;
              const isCollapsed = collapsedSections[si] ?? false;
              const secErr = sectionErrors[si];

              return (
                <div
                  key={`${si}-${section.key}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const payload = parseDrag(e);
                    if (!payload) return;
                    if (payload.kind === "new") {
                      addFieldToSection(payload.fieldType, si);
                    } else if (payload.kind === "move-field") {
                      moveField(payload.fromSection, payload.fromIndex, si, section.questions.length);
                    } else if (payload.kind === "move-section" && payload.fromSection !== si) {
                      commit((d) => ({ ...d, sections: moveItem(d.sections, payload.fromSection, si) }));
                    }
                  }}
                  className={cn(
                    "dark:bg-card rounded-xl border bg-white shadow-xs transition-all",
                    secErr
                      ? "dark:border-red-400/40 dark:ring-red-400/40 border-red-300 ring-1 ring-red-200"
                      : isSecSelected
                        ? "border-primary ring-1 ring-primary/30"
                        : "dark:border-border border-slate-200",
                  )}
                >
                  {/* Section header */}
                  <div
                    draggable
                    onDragStart={(e) => onDragStart(e, { kind: "move-section", fromSection: si })}
                    onClick={() => {
                      setSelectedSectionIdx(si);
                      setSelectedFieldKey(null);
                    }}
                    className="dark:bg-muted flex cursor-pointer items-center gap-2 rounded-t-xl bg-slate-50 px-3 py-2.5"
                  >
                    <GripVertical className="dark:text-muted-foreground h-4 w-4 shrink-0 text-slate-400" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCollapsedSections((p) => ({ ...p, [si]: !isCollapsed }));
                      }}
                      className="dark:text-muted-foreground dark:hover:bg-accent rounded p-0.5 text-slate-500 hover:bg-slate-200"
                    >
                      {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <span className="dark:text-foreground text-sm font-bold text-slate-900">
                        {si + 1}. {section.title.en || "(untitled section)"}
                      </span>
                      <span className="dark:text-muted-foreground ml-2 text-xs text-slate-500">
                        ({section.questions.length})
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => moveSection(si, -1)}
                        disabled={si === 0}
                        className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30"
                        title="Move section up"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(si, 1)}
                        disabled={si === definition.sections.length - 1}
                        className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30"
                        title="Move section down"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateSection(si)}
                        className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-400 hover:bg-slate-200"
                        title="Duplicate section"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {confirmDelete === `sec-${si}` ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => removeSection(si)}
                            className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="dark:text-muted-foreground rounded px-1.5 py-0.5 text-[11px] text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(`sec-${si}`)}
                          className="dark:text-muted-foreground dark:hover:bg-red-950/60 dark:hover:text-red-300 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete section"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {secErr && (
                    <div className="dark:border-red-400/40 dark:bg-red-950/60 dark:text-red-300 border-t border-red-100 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                      {secErr}
                    </div>
                  )}

                  {/* Section fields grid */}
                  {!isCollapsed && (
                    <div className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-12">
                      {section.questions.length === 0 ? (
                        <div className="dark:border-border dark:text-muted-foreground col-span-12 rounded-lg border-2 border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                          Drop a field here or click one from the left panel
                        </div>
                      ) : (
                        section.questions.map((q, qi) => {
                          const qId = `${si}-${qi}`;
                          const qErr = questionErrors[qId];
                          const isSelected = selectedFieldKey === q.key;
                          const meta = getFieldMeta(q.type);
                          const Icon = meta?.icon;

                          return (
                            <div
                              key={q.key}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                onDragStart(e, { kind: "move-field", fromSection: si, fromIndex: qi });
                              }}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const payload = parseDrag(e);
                                if (!payload) return;
                                if (payload.kind === "new") {
                                  addFieldToSection(payload.fieldType, si, qi);
                                } else if (payload.kind === "move-field") {
                                  moveField(payload.fromSection, payload.fromIndex, si, qi);
                                }
                              }}
                              onClick={() => {
                                setSelectedSectionIdx(si);
                                setSelectedFieldKey(q.key);
                              }}
                              className={cn(
                                "col-span-1 cursor-pointer rounded-lg border p-2.5 transition-all",
                                WIDTH_SPAN[q.width ?? "100"],
                                qErr
                                  ? "dark:border-red-400/40 dark:bg-red-950/40 dark:ring-red-400/40 border-red-300 bg-red-50/40 ring-1 ring-red-200"
                                  : isSelected
                                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                                    : "dark:border-border dark:bg-card dark:hover:border-border border-slate-200 bg-white hover:border-slate-300",
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <GripVertical className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" />
                                  {Icon && <Icon className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-500" />}
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="dark:text-foreground truncate text-xs font-semibold text-slate-900">
                                        {q.label.en || q.label.am || "(untitled field)"}
                                      </span>
                                      {q.required && <span className="dark:text-red-300 text-xs font-bold text-red-600">*</span>}
                                    </div>
                                    <span className="dark:text-muted-foreground text-[11px] text-slate-500">
                                      {meta?.label ?? q.type}
                                      {q.width && q.width !== "100" ? ` · ${q.width}%` : ""}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={() => moveField(si, qi, si, qi - 1)}
                                    disabled={qi === 0}
                                    className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                                    title="Move up"
                                  >
                                    <ChevronUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveField(si, qi, si, qi + 2)}
                                    disabled={qi === section.questions.length - 1}
                                    className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30"
                                    title="Move down"
                                  >
                                    <ChevronDown className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => duplicateField(si, qi)}
                                    className="dark:text-muted-foreground dark:hover:bg-accent rounded p-1 text-slate-400 hover:bg-slate-100"
                                    title="Duplicate field"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                  {confirmDelete === `fld-${q.key}` ? (
                                    <button
                                      type="button"
                                      onClick={() => removeField(si, qi)}
                                      className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                    >
                                      Delete
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDelete(`fld-${q.key}`)}
                                      className="dark:text-muted-foreground dark:hover:bg-red-950/60 dark:hover:text-red-300 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      title="Delete field"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {qErr && <p className="dark:text-red-300 mt-1.5 text-[11px] font-medium text-red-600">{qErr}</p>}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            <Button
              type="button"
              variant="outline"
              onClick={addSection}
              className="dark:border-border dark:text-muted-foreground h-10 border-dashed border-slate-300 text-xs text-slate-600"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add Section
            </Button>

            {/* Collapsible Rating Scale Settings */}
            <section className="dark:border-border dark:bg-card rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setScaleOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="dark:text-muted-foreground h-4 w-4 text-slate-500" />
                  <span className="dark:text-foreground text-xs font-bold text-slate-900">Rating scale settings</span>
                  <span className="dark:text-muted-foreground text-xs text-slate-500">
                    ({definition.scale.min}–{definition.scale.max} · satisfied from {definition.scale.satisfiedFrom ?? 4})
                  </span>
                </div>
                {scaleOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {scaleOpen && (
                <div className="dark:border-border grid grid-cols-3 gap-3 border-t border-slate-100 p-4">
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Min</label>
                    <Input
                      type="number"
                      value={definition.scale.min}
                      onChange={(e) =>
                        commit((d) => ({ ...d, scale: { ...d.scale, min: Number(e.target.value) || 1 } }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Max</label>
                    <Input
                      type="number"
                      value={definition.scale.max}
                      onChange={(e) =>
                        commit((d) => ({ ...d, scale: { ...d.scale, max: Number(e.target.value) || 5 } }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="dark:text-muted-foreground mb-1 block text-xs text-slate-600">Satisfied from</label>
                    <Input
                      type="number"
                      value={definition.scale.satisfiedFrom ?? ""}
                      onChange={(e) =>
                        commit((d) => ({
                          ...d,
                          scale: { ...d.scale, satisfiedFrom: e.target.value ? Number(e.target.value) : undefined },
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              )}
            </section>
          </main>

          {/* RIGHT PANEL: Properties Inspector */}
          <aside className="dark:border-border dark:bg-card border-t border-slate-200 bg-white lg:col-span-3 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto lg:border-l lg:border-t-0">
            <FieldPropertiesPanel
              selectedField={selectedField}
              selectedSection={selectedSection}
              onUpdateField={updateSelectedField}
              onUpdateSection={updateSelectedSection}
              disabled={saving}
            />
          </aside>
        </div>
      )}

      <LogicRuleBuilder
        open={logicOpen}
        onClose={() => setLogicOpen(false)}
        definition={definition}
        onUpdateRules={(logicRules, crossFieldRules) =>
          commit((d) => ({ ...d, logicRules, crossFieldRules }))
        }
      />

      <FormSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        definition={definition}
        formTitle={data.title}
        onUpdateDefinition={(nextDef) => commit(() => nextDef)}
      />

      <VersionHistoryDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        surveyId={surveyId}
      />

      <StartAcceptingDialog
        survey={startAcceptingAfterPublish && currentSurvey ? currentSurvey : null}
        onClose={() => setStartAcceptingAfterPublish(false)}
      />
    </div>
  );
}
