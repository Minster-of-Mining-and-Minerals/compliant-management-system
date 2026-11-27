"use client";

import { History, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useListSurveyVersionsQuery,
  useRestoreSurveyVersionMutation,
} from "@/redux/api/surveyApi";
import { formatDate } from "@/utils/date";

interface VersionHistoryDialogProps {
  open: boolean;
  onClose: () => void;
  surveyId: string;
}

export default function VersionHistoryDialog({
  open,
  onClose,
  surveyId,
}: VersionHistoryDialogProps) {
  const { data: versions = [], isLoading } = useListSurveyVersionsQuery(surveyId, {
    skip: !open,
  });
  const [restoreVersion, { isLoading: restoring }] = useRestoreSurveyVersionMutation();

  const handleRestore = async (versionId: string, versionNumber: number) => {
    try {
      const res = await restoreVersion({ surveyId, versionId }).unwrap();
      toast.success(`Restored v${versionNumber} as v${res.version_number}`);
      onClose();
    } catch {
      toast.error("Could not restore this version.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4" />
            Version History
          </DialogTitle>
          <DialogDescription>
            Published versions are immutable. Restoring an older version creates a new latest version without affecting existing rounds.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="dark:bg-muted h-32 animate-pulse rounded-lg bg-slate-100" />
        ) : (
          <ul className="dark:divide-border divide-y divide-slate-200">
            {versions.map((v, idx) => (
              <li key={v.version_id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-foreground">
                      Version {v.version_number}
                    </span>
                    {idx === 0 && (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Latest
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-muted-foreground">
                    {formatDate(v.created_at)}
                    {v.creator ? ` · ${v.creator.full_name}` : ""}
                    {` · ${v.section_count} section(s), ${v.field_count} field(s)`}
                  </span>
                  {v.rounds.length > 0 && (
                    <span className="dark:text-muted-foreground text-[11px] text-slate-500">
                      Used by rounds: {v.rounds.map((r) => r.name).join(", ")}
                    </span>
                  )}
                </div>

                {idx > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={restoring}
                    onClick={() => handleRestore(v.version_id, v.version_number)}
                    className="h-8 shrink-0 text-xs"
                  >
                    <RotateCcw className="mr-1 h-3.5 w-3.5" />
                    Restore
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
