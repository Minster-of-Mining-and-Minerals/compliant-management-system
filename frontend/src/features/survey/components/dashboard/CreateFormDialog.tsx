"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateSurveyMutation } from "@/redux/api/surveyApi";
import { FORM_TEMPLATES, type FormTemplate } from "../../templates/formTemplates";
import FormTemplateGallery from "./FormTemplateGallery";

export default function CreateFormDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [createSurvey, { isLoading }] = useCreateSurveyMutation();

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedTemplate, setSelectedTemplate] = useState<FormTemplate>(FORM_TEMPLATES[0]);
  const [title, setTitle] = useState("");
  const [titleAm, setTitleAm] = useState("");
  const [code, setCode] = useState("");
  const [audience, setAudience] = useState<"external" | "internal">("external");
  const [collectionMode, setCollectionMode] = useState<"round_based" | "continuous">("round_based");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | undefined>();

  const resetAndClose = () => {
    setStep(1);
    setTitle("");
    setTitleAm("");
    setCode("");
    setDescription("");
    setError(undefined);
    onClose();
  };

  const handleTemplateSelect = (tpl: FormTemplate) => {
    setSelectedTemplate(tpl);
    setAudience(tpl.audience);
  };

  const submit = async () => {
    const cleanCode = (code || title.toLowerCase().replace(/[^a-z0-9]+/g, "_"))
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);

    if (title.trim().length < 2 || cleanCode.length < 2) {
      setError("Enter a valid English title and URL code.");
      return;
    }

    try {
      const created = await createSurvey({
        code: cleanCode,
        audience,
        title: title.trim(),
        title_am: titleAm.trim() || undefined,
        description: description.trim() || undefined,
        definition: {
          ...selectedTemplate.definition,
          settings: {
            ...selectedTemplate.definition.settings,
            collectionMode,
          },
        },
      }).unwrap();

      toast.success("Form created. Opening the form builder...");
      resetAndClose();
      router.push(`/survey-admin/editor/${created.survey_id}`);
    } catch (err) {
      setError((err as { data?: { message?: string } })?.data?.message || "Could not create form.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !isLoading && resetAndClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {step === 1 ? "Step 1: Choose a template" : "Step 2: Form details"}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? "Select a starting template or begin with a blank form."
              : `Using template: ${selectedTemplate.name}`}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <div className="py-2">
            <FormTemplateGallery
              selectedId={selectedTemplate.id}
              onSelect={handleTemplateSelect}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-3 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Form title (English)" required error={error}>
                <Input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError(undefined);
                  }}
                  placeholder="e.g. Quarterly Mining Inspection"
                  className="h-10"
                />
              </Field>
              <Field label="Form title (Amharic)">
                <Input
                  value={titleAm}
                  onChange={(e) => setTitleAm(e.target.value)}
                  placeholder="የአማርኛ ርዕስ"
                  className="h-10"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="URL code" description="Lowercase letters, numbers, underscores">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="auto-generated from title"
                  className="h-10 font-mono text-xs"
                />
              </Field>
              <Field label="Audience & access">
                <Select value={audience} onValueChange={(v) => setAudience(v as "external" | "internal")}>
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="external">Public (external citizens)</SelectItem>
                    <SelectItem value="internal">Staff (authenticated internal)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field label="Collection mode">
              <Select value={collectionMode} onValueChange={(v) => setCollectionMode(v as "round_based" | "continuous")}>
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="round_based">Round-based (periodic surveys &amp; KPIs)</SelectItem>
                  <SelectItem value="continuous">Continuous (ongoing requests &amp; reports)</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field label="Description (optional)">
              <TextArea
                rows={2}
                value={description}
                onChange={(val) => setDescription(val)}
                placeholder="Brief purpose of this form..."
              />
            </Field>
          </div>
        )}

        <DialogFooter className="gap-2">
          {step === 2 ? (
            <>
              <Button type="button" variant="outline" onClick={() => setStep(1)} disabled={isLoading}>
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Back
              </Button>
              <Button type="button" onClick={submit} disabled={isLoading} className="bg-primary text-primary-foreground">
                {isLoading ? "Creating..." : "Create & open builder"}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={resetAndClose}>
                Cancel
              </Button>
              <Button type="button" onClick={() => setStep(2)} className="bg-primary text-primary-foreground">
                Continue
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
