"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useStartCollectingMutation,
  useStopCollectingMutation,
  useToggleArchiveSurveyMutation,
} from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";

const NEW_ROUND = "__new__";

export function StartAcceptingDialog({
  survey,
  onClose,
}: {
  survey: SurveyListItem | null;
  onClose: () => void;
}) {
  const [startCollecting, { isLoading }] = useStartCollectingMutation();
  const [toggleArchive, { isLoading: restoring }] = useToggleArchiveSurveyMutation();

  const isContinuous = survey?.collection_mode === "continuous";
  const reusableRounds = (survey?.rounds ?? []).filter((r) => r.status === "draft" || r.status === "closed");

  const [selectedRoundId, setSelectedRoundId] = useState<string>(NEW_ROUND);
  const [roundName, setRoundName] = useState("");
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");

  // Reset the form when the dialog opens for a survey (or a different one). Keyed on
  // the id, not the object, so a background refresh of the survey list does not wipe
  // what the user is typing. Done while rendering rather than in an effect.
  const surveyKey = survey?.survey_id ?? null;
  const [resetFor, setResetFor] = useState<string | null>(null);
  if (surveyKey !== resetFor) {
    setResetFor(surveyKey);
    if (survey) {
      const draft = survey.rounds.find((r) => r.status === "draft");
      setSelectedRoundId(draft ? draft.round_id : NEW_ROUND);
      setRoundName("");
      setOpensAt("");
      setClosesAt("");
    }
  }

  if (!survey) return null;

  const handleRestoreFirst = async () => {
    try {
      await toggleArchive({ surveyId: survey.survey_id, is_active: true }).unwrap();
      toast.success("Form restored. You can now start accepting responses.");
    } catch {
      toast.error("Could not restore form.");
    }
  };

  const handleStart = async () => {
    try {
      if (isContinuous) {
        const closedOngoing = survey.rounds.find((r) => r.status === "closed");
        await startCollecting({
          surveyId: survey.survey_id,
          ...(closedOngoing ? { roundId: closedOngoing.round_id } : { name: "Ongoing collection" }),
          closes_at: closesAt ? new Date(`${closesAt}T23:59:59`).toISOString() : null,
        }).unwrap();
      } else if (selectedRoundId !== NEW_ROUND) {
        await startCollecting({
          surveyId: survey.survey_id,
          roundId: selectedRoundId,
        }).unwrap();
      } else {
        const name = roundName.trim();
        if (name.length < 2) {
          toast.error("Enter a round name (at least 2 characters).");
          return;
        }
        await startCollecting({
          surveyId: survey.survey_id,
          name,
          opens_at: opensAt ? new Date(`${opensAt}T00:00:00`).toISOString() : null,
          closes_at: closesAt ? new Date(`${closesAt}T23:59:59`).toISOString() : null,
        }).unwrap();
      }
      toast.success("Form is now accepting responses.");
      onClose();
    } catch (err) {
      toast.error((err as { data?: { message?: string } })?.data?.message || "Could not start accepting responses.");
    }
  };

  return (
    <Dialog open={Boolean(survey)} onOpenChange={(o) => !o && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Start accepting responses</DialogTitle>
          <DialogDescription>
            {survey.title} · {isContinuous ? "Continuous collection" : "Round-based collection"}
          </DialogDescription>
        </DialogHeader>

        {!survey.is_active ? (
          <div className="dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-300 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            This form is currently archived. Restore it first before accepting responses.
          </div>
        ) : !survey.latest_version ? (
          <div className="dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-300 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Publish a version of this form in the builder before accepting responses.
          </div>
        ) : isContinuous ? (
          <div className="flex flex-col gap-3 py-2">
            <p className="dark:text-muted-foreground text-xs text-slate-600">
              This form uses continuous collection and will accept responses until you stop it or an optional closing date is reached.
            </p>
            <Field label="Optional closing date">
              <Input type="date" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} className="h-10" />
            </Field>
          </div>
        ) : (
          <div className="flex flex-col gap-4 py-2">
            {reusableRounds.length > 0 && (
              <Field label="Collection round">
                <Select value={selectedRoundId} onValueChange={setSelectedRoundId}>
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reusableRounds.map((r) => (
                      <SelectItem key={r.round_id} value={r.round_id}>
                        {r.name} ({r.status === "draft" ? "Draft — open" : "Closed — reopen"})
                      </SelectItem>
                    ))}
                    <SelectItem value={NEW_ROUND}>+ Create and open a new round</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}

            {selectedRoundId === NEW_ROUND && (
              <>
                <Field label="New round name" required description="e.g. 2027 Q1">
                  <Input
                    value={roundName}
                    onChange={(e) => setRoundName(e.target.value)}
                    placeholder="2027 Q1"
                    className="h-10"
                  />
                </Field>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Opens (optional)">
                    <Input type="date" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} className="h-10" />
                  </Field>
                  <Field label="Closes (optional)">
                    <Input type="date" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} className="h-10" />
                  </Field>
                </div>
              </>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading || restoring}>
            Cancel
          </Button>
          {!survey.is_active ? (
            <Button type="button" onClick={handleRestoreFirst} disabled={restoring} className="bg-primary text-primary-foreground">
              {restoring ? "Restoring..." : "Restore form"}
            </Button>
          ) : survey.latest_version > 0 ? (
            <Button type="button" onClick={handleStart} disabled={isLoading} className="bg-primary text-primary-foreground">
              {isLoading ? "Starting..." : "Start accepting responses"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StopAcceptingDialog({
  survey,
  onClose,
}: {
  survey: SurveyListItem | null;
  onClose: () => void;
}) {
  const [stopCollecting, { isLoading }] = useStopCollectingMutation();

  const handleStop = async () => {
    if (!survey) return;
    try {
      await stopCollecting(survey.survey_id).unwrap();
      toast.success("Response collection stopped. Existing responses are preserved.");
      onClose();
    } catch {
      toast.error("Could not stop response collection.");
    }
  };

  return (
    <Dialog open={Boolean(survey)} onOpenChange={(o) => !o && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Stop accepting responses?</DialogTitle>
          <DialogDescription>
            This will close the active collection round for <strong>{survey?.title}</strong>. All collected responses will be preserved and remain available in analytics and exports.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="button" onClick={handleStop} disabled={isLoading} className="bg-primary text-primary-foreground">
            {isLoading ? "Stopping..." : "Stop accepting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
