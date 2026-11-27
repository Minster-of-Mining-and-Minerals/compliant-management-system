"use client";

import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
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
import type { FormAppearance, SurveyDefinition } from "@/redux/types/survey";

interface FormSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  definition: SurveyDefinition;
  formTitle: string;
  onUpdateDefinition: (def: SurveyDefinition) => void;
}

export default function FormSettingsDialog({
  open,
  onClose,
  definition,
  formTitle,
  onUpdateDefinition,
}: FormSettingsDialogProps) {
  const appearance: FormAppearance = definition.appearance ?? {};

  const patchAppearance = (patch: Partial<FormAppearance>) => {
    onUpdateDefinition({
      ...definition,
      appearance: { ...appearance, ...patch },
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(definition, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${formTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "form"}-definition.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SurveyDefinition;
      if (!parsed || !Array.isArray(parsed.sections) || !parsed.scale) {
        toast.error("Invalid form definition JSON.");
        return;
      }
      onUpdateDefinition(parsed);
      toast.success("Form definition imported. Review and save as a new version.");
      onClose();
    } catch {
      toast.error("Could not parse the selected JSON file.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Form Settings &amp; Appearance</DialogTitle>
          <DialogDescription>
            Configure layout mode, numbering, custom submit text, or import/export the JSON schema.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <label className="dark:text-foreground text-xs font-semibold text-slate-700">Collection mode</label>
            <Select
              value={definition.settings?.collectionMode ?? "round_based"}
              onValueChange={(v) =>
                onUpdateDefinition({
                  ...definition,
                  settings: {
                    ...definition.settings,
                    collectionMode: v as "round_based" | "continuous",
                  },
                })
              }
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="round_based">Round-based (named periods &amp; comparisons)</SelectItem>
                <SelectItem value="continuous">Continuous (simplified ongoing collection)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="dark:text-foreground text-xs font-semibold text-slate-700">Layout mode</label>
            <Select
              value={appearance.layoutMode ?? "multi_step"}
              onValueChange={(v) =>
                patchAppearance({ layoutMode: v as "single_page" | "multi_step" })
              }
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="multi_step">Multi-step wizard (one section per step)</SelectItem>
                <SelectItem value="single_page">Single page (all sections stacked)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <label className="dark:text-foreground inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={appearance.showQuestionNumbers ?? false}
              onChange={(e) => patchAppearance({ showQuestionNumbers: e.target.checked })}
              className="dark:border-border h-4 w-4 rounded border-slate-300"
            />
            Show automatic question numbers (1, 2, 3…)
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="dark:text-muted-foreground mb-1 block text-xs font-medium text-slate-600">
                Submit button (English)
              </label>
              <Input
                value={appearance.submitLabel?.en ?? ""}
                onChange={(e) =>
                  patchAppearance({
                    submitLabel: { en: e.target.value, am: appearance.submitLabel?.am ?? "" },
                  })
                }
                placeholder="Submit"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label className="dark:text-muted-foreground mb-1 block text-xs font-medium text-slate-600">
                Submit button (Amharic)
              </label>
              <Input
                value={appearance.submitLabel?.am ?? ""}
                onChange={(e) =>
                  patchAppearance({
                    submitLabel: { en: appearance.submitLabel?.en ?? "", am: e.target.value },
                  })
                }
                placeholder="ላክ"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="dark:border-border flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="outline" onClick={handleExportJson} className="h-9 text-xs">
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export JSON
            </Button>
            <label className="dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              Import JSON
              <input type="file" accept=".json,application/json" onChange={handleImportJson} className="hidden" />
            </label>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
