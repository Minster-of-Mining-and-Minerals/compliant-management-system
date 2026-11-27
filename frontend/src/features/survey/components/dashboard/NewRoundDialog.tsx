"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCreateSurveyRoundMutation } from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";
import { serverFieldErrors, type FormErrors } from "@/utils/validation";

export default function NewRoundDialog({
  survey,
  onClose,
}: {
  survey: SurveyListItem | null;
  onClose: () => void;
}) {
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
          <DialogTitle>New collection round</DialogTitle>
          <DialogDescription>
            {survey?.title} · uses the latest published version (v{survey?.latest_version}).
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2">
          <Field label="Round name" required error={errors.name} description="For example 2027 Q1">
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((p) => ({ ...p, name: undefined }));
              }}
              className="h-10"
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Opens" description="Optional">
              <Input type="date" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} className="h-10" />
            </Field>
            <Field label="Closes" error={errors.closes_at} description="Optional">
              <Input
                type="date"
                value={closesAt}
                onChange={(e) => {
                  setClosesAt(e.target.value);
                  setErrors((p) => ({ ...p, closes_at: undefined }));
                }}
                className="h-10"
              />
            </Field>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={close} disabled={isLoading}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={isLoading} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {isLoading ? "Creating..." : "Create round"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
