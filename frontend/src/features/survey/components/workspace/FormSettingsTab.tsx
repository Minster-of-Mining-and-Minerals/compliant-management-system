"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  Check,
  Globe,
  History,
  Layers,
  Lock,
  Radio,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextArea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useGetSurveyDefinitionQuery,
  useToggleArchiveSurveyMutation,
  useUpdateSurveyDefinitionMutation,
  useUpdateSurveyMetadataMutation,
} from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";
import { cn } from "@/lib/utils";
import VersionHistoryDialog from "../VersionHistoryDialog";
import { getOpenRound, isAnonymousSurvey } from "../dashboard/formHelpers";
import PrivacyInformation from "../dashboard/PrivacyInformation";
import { SectionCard } from "./shared";

type SettingsSection = "general" | "access" | "collection" | "privacy" | "versions" | "danger";

export default function FormSettingsTab({
  survey,
  canManage,
}: {
  survey: SurveyListItem;
  canManage: boolean;
}) {
  const tConfirm = useTranslations("SurveyAdmin.confirm");
  const tWork = useTranslations("SurveyAdmin.workspace");
  const tCol = useTranslations("SurveyAdmin.collection");
  const [updateMeta, { isLoading: savingMeta }] = useUpdateSurveyMetadataMutation();
  const [toggleArchive, { isLoading: archiving }] = useToggleArchiveSurveyMutation();
  const { data: defData } = useGetSurveyDefinitionQuery(survey.survey_id);
  const [updateDef, { isLoading: savingDef }] = useUpdateSurveyDefinitionMutation();

  const [section, setSection] = useState<SettingsSection>("general");
  const [title, setTitle] = useState(survey.title);
  const [titleAm, setTitleAm] = useState(survey.title_am ?? "");
  const [description, setDescription] = useState(survey.description ?? "");
  const [descriptionAm, setDescriptionAm] = useState(survey.description_am ?? "");
  const [audience, setAudience] = useState<"internal" | "external">(survey.audience);
  const [collectionMode, setCollectionMode] = useState<"round_based" | "continuous">(
    survey.collection_mode ?? "round_based",
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [archiveConfirm, setArchiveConfirm] = useState(false);

  const generalDirty =
    title !== survey.title ||
    titleAm !== (survey.title_am ?? "") ||
    description !== (survey.description ?? "") ||
    descriptionAm !== (survey.description_am ?? "");
  const accessDirty = audience !== survey.audience;
  const collectionDirty = collectionMode !== (survey.collection_mode ?? "round_based");

  const switchSection = (next: SettingsSection) => {
    if (
      (section === "general" && generalDirty) ||
      (section === "access" && accessDirty) ||
      (section === "collection" && collectionDirty)
    ) {
      toast.warning(tWork("unsavedChangesWarning"));
      return;
    }
    setSection(next);
  };

  const handleSaveGeneral = async () => {
    if (title.trim().length < 2) {
      toast.error(tWork("titleTooShortError"));
      return;
    }
    try {
      await updateMeta({
        surveyId: survey.survey_id,
        title: title.trim(),
        title_am: titleAm.trim(),
        description: description.trim(),
        description_am: descriptionAm.trim(),
      }).unwrap();
      toast.success(tWork("generalSavedSuccess"));
    } catch {
      toast.error(tWork("generalSaveError"));
    }
  };

  const handleSaveAccess = async () => {
    try {
      await updateMeta({ surveyId: survey.survey_id, audience }).unwrap();
      toast.success(tWork("accessSavedSuccess"));
    } catch {
      toast.error(tWork("accessSaveError"));
    }
  };

  const handleSaveCollectionMode = async () => {
    if (!defData?.definition) return;
    try {
      await updateDef({
        surveyId: survey.survey_id,
        definition: {
          ...defData.definition,
          settings: { ...defData.definition.settings, collectionMode },
        },
      }).unwrap();
      toast.success(tWork("collectionSavedSuccess"));
    } catch {
      toast.error(tWork("collectionSaveError"));
    }
  };

  const confirmArchiveToggle = async () => {
    try {
      await toggleArchive({
        surveyId: survey.survey_id,
        is_active: !survey.is_active,
      }).unwrap();
      toast.success(survey.is_active ? tWork("archivedSuccess") : tWork("restoredSuccess"));
      setArchiveConfirm(false);
    } catch {
      toast.error(tWork("archiveStatusError"));
    }
  };

  const navItems: { id: SettingsSection; label: string; icon: typeof Settings2 }[] = [
    { id: "general", label: tWork("settingsGeneral"), icon: Settings2 },
    { id: "access", label: tWork("settingsAccess"), icon: Users },
    { id: "collection", label: tWork("settingsCollection"), icon: Layers },
    { id: "privacy", label: tWork("settingsPrivacy"), icon: ShieldCheck },
    { id: "versions", label: tWork("settingsVersions"), icon: History },
    { id: "danger", label: tWork("settingsDanger"), icon: AlertTriangle },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Vertical Settings Navigation (horizontal scroll on mobile) */}
      <nav
        aria-label={tWork("settings")}
        className="flex flex-row gap-1 overflow-x-auto pb-1 lg:col-span-3 lg:flex-col lg:pb-0"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchSection(item.id)}
              className={cn(
                "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                active
                  ? "bg-primary/10 font-semibold text-primary"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Settings Content */}
      <div className="max-w-3xl lg:col-span-9">
        {section === "general" && (
          <SectionCard>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {tWork("generalSettingsTitle")}
            </h3>
            <div className="mt-4 flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={tWork("titleEnglishLabel")} required>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={!canManage || savingMeta}
                    className="h-10"
                  />
                </Field>
                <Field label={tWork("titleAmharicLabel")}>
                  <Input
                    value={titleAm}
                    onChange={(e) => setTitleAm(e.target.value)}
                    disabled={!canManage || savingMeta}
                    className="h-10"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={tWork("descEnglishLabel")}>
                  <TextArea
                    rows={3}
                    value={description}
                    onChange={setDescription}
                    disabled={!canManage || savingMeta}
                  />
                </Field>
                <Field label={tWork("descAmharicLabel")}>
                  <TextArea
                    rows={3}
                    value={descriptionAm}
                    onChange={setDescriptionAm}
                    disabled={!canManage || savingMeta}
                  />
                </Field>
              </div>
              <Field label={tWork("urlCodeLabel")} description={tWork("urlCodeDesc")}>
                <div className="relative max-w-xs">
                  <Lock
                    className="dark:text-muted-foreground pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 text-slate-400"
                    aria-hidden
                  />
                  <Input
                    value={survey.code}
                    readOnly
                    className="h-10 bg-slate-50 pl-8 font-mono text-xs text-slate-600 dark:bg-muted/60 dark:text-muted-foreground"
                  />
                </div>
              </Field>
              {canManage && (
                <div className="flex justify-end border-t border-slate-100 pt-4 dark:border-border">
                  <Button
                    type="button"
                    onClick={handleSaveGeneral}
                    disabled={savingMeta || !generalDirty}
                    className="h-9 bg-primary px-4 text-xs font-semibold text-primary-foreground"
                  >
                    <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    {savingMeta ? tWork("saving") : tWork("saveGeneralBtn")}
                  </Button>
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {section === "access" && (
          <SectionCard>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {tWork("settingsAccess")}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-muted-foreground">
              {tWork("accessSectionDesc")}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={tWork("audienceLabel")}>
              {(
                [
                  {
                    value: "external" as const,
                    icon: Globe,
                    title: tWork("audiencePublicTitle"),
                    desc: tWork("audiencePublicDesc"),
                  },
                  {
                    value: "internal" as const,
                    icon: Users,
                    title: tWork("audienceInternalTitle"),
                    desc: tWork("audienceInternalDesc"),
                  },
                ] as const
              ).map((opt) => {
                const selected = audience === opt.value;
                const OptIcon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={!canManage || savingMeta}
                    onClick={() => setAudience(opt.value)}
                    className={cn(
                      "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 hover:border-slate-300 dark:border-border dark:hover:border-input",
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <OptIcon className={cn("h-4 w-4", selected ? "text-primary" : "dark:text-muted-foreground text-slate-500")} aria-hidden />
                      {selected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-3 w-3" aria-hidden />
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {opt.title}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-muted-foreground">
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            {canManage && (
              <div className="mt-4 flex justify-end border-t border-slate-100 pt-4 dark:border-border">
                <Button
                  type="button"
                  onClick={handleSaveAccess}
                  disabled={savingMeta || !accessDirty}
                  className="h-9 bg-primary px-4 text-xs font-semibold text-primary-foreground"
                >
                  <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  {savingMeta ? tWork("saving") : tWork("saveAccessBtn")}
                </Button>
              </div>
            )}
          </SectionCard>
        )}

        {section === "collection" && (
          <SectionCard>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {tWork("collectionModeTitle")}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-muted-foreground">
              {tWork("collectionModeDesc")}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={tWork("collectionModeTitle")}>
              {(
                [
                  {
                    value: "round_based" as const,
                    icon: Layers,
                    title: tCol("roundBased"),
                    desc: tWork("roundBasedDesc"),
                  },
                  {
                    value: "continuous" as const,
                    icon: Radio,
                    title: tCol("continuous"),
                    desc: tWork("continuousDesc"),
                  },
                ] as const
              ).map((opt) => {
                const selected = collectionMode === opt.value;
                const OptIcon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={!canManage || savingDef}
                    onClick={() => setCollectionMode(opt.value)}
                    className={cn(
                      "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 hover:border-slate-300 dark:border-border dark:hover:border-input",
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <OptIcon className={cn("h-4 w-4", selected ? "text-primary" : "dark:text-muted-foreground text-slate-500")} aria-hidden />
                      {selected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-3 w-3" aria-hidden />
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {opt.title}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-muted-foreground">
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            {canManage && (
              <div className="mt-4 flex justify-end border-t border-slate-100 pt-4 dark:border-border">
                <Button
                  type="button"
                  onClick={handleSaveCollectionMode}
                  disabled={savingDef || !collectionDirty}
                  className="h-9 bg-primary px-4 text-xs font-semibold text-primary-foreground"
                >
                  <Save className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  {savingDef ? tWork("saving") : tWork("saveCollectionBtn")}
                </Button>
              </div>
            )}
          </SectionCard>
        )}

        {section === "privacy" && (
          <div className="flex flex-col gap-4">
            <SectionCard>
              <div className="flex items-center gap-2">
                <Lock className="dark:text-muted-foreground h-4 w-4 text-slate-500" aria-hidden />
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                  {tWork("mandatoryPrivacyTitle")}
                </h3>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-muted-foreground">
                {tWork("mandatoryPrivacyDesc")}
              </p>
            </SectionCard>
            {isAnonymousSurvey(survey) ? (
              <PrivacyInformation />
            ) : (
              <SectionCard className="text-xs leading-relaxed text-slate-600 dark:text-muted-foreground">
                {tWork("identifiedPrivacyDesc")}
              </SectionCard>
            )}
          </div>
        )}

        {section === "versions" && (
          <SectionCard className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                {tWork("publishedVersionsTitle")}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-muted-foreground">
                {tWork("publishedVersionsDesc", { version: `v${survey.latest_version}` })}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setHistoryOpen(true)}
              className="h-9 shrink-0 text-xs font-medium"
            >
              <History className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {tWork("viewRestoreVersionsBtn")}
            </Button>
          </SectionCard>
        )}

        {section === "danger" && (
          <SectionCard className="flex flex-col justify-between gap-4 border-red-200 dark:border-red-900/50 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                {survey.is_active ? tWork("archiveFormTitle") : tWork("restoreFormTitle")}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-muted-foreground">
                {survey.is_active ? tWork("archiveFormDesc") : tWork("restoreFormDesc")}
              </p>
            </div>
            {canManage && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setArchiveConfirm(true)}
                className="h-9 shrink-0 border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                {survey.is_active ? (
                  <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                ) : (
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                )}
                {survey.is_active ? tWork("archiveFormBtn") : tWork("restoreForm")}
              </Button>
            )}
          </SectionCard>
        )}
      </div>

      <VersionHistoryDialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        surveyId={survey.survey_id}
      />

      <Dialog open={archiveConfirm} onOpenChange={(o) => !o && !archiving && setArchiveConfirm(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {survey.is_active
                ? tConfirm("archiveTitle", { name: survey.title })
                : tConfirm("restoreTitle", { name: survey.title })}
            </DialogTitle>
            <DialogDescription>
              {survey.is_active ? tConfirm("archiveDesc") : tConfirm("restoreDesc")}
            </DialogDescription>
          </DialogHeader>
          {survey.is_active && getOpenRound(survey) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              {tWork("archiveOpenRoundWarning", { name: getOpenRound(survey)?.name ?? "" })}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setArchiveConfirm(false)}
              disabled={archiving}
            >
              {tConfirm("cancel")}
            </Button>
            <Button
              type="button"
              onClick={confirmArchiveToggle}
              disabled={archiving}
              className="bg-primary text-primary-foreground"
            >
              {tConfirm("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
