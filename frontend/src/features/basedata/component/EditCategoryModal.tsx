"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextArea } from "@/components/ui/textarea";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { hasErrors, validateCategoryFields, type FormErrors, serverFieldErrors } from "@/utils/validation";
import { useUpdateComplaintCategoryMutation } from "@/redux/api/complaintCategoryApi";
import type { ComplaintCategory } from "@/redux/types/complaintCategory";

interface EditCategoryModalProps {
  category: ComplaintCategory | null;
  onClose: () => void;
}

// Hard input limits; the full rules live in validateCategoryFields (mirrors the backend)
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

type CategoryField = "name" | "description" | "nameAm" | "descriptionAm";

const labelClass = "dark:text-foreground block text-sm font-medium text-slate-700";

export default function EditCategoryModal({ category, onClose }: EditCategoryModalProps) {
  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAm, setDescriptionAm] = useState("");
  const [errors, setErrors] = useState<FormErrors<CategoryField>>({});

  const clearError = (field: CategoryField) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const [updateCategory, { isLoading }] = useUpdateComplaintCategoryMutation();

  // Load the selected category's current values whenever the modal opens for one
  useEffect(() => {
    if (category) {
      setName(category.name ?? "");
      setNameAm(category.name_am ?? "");
      setDescription(category.description ?? "");
      setDescriptionAm(category.description_am ?? "");
      setErrors({});
    }
  }, [category]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category) return;

    const trimmed = name.trim();
    const nextErrors = validateCategoryFields({ name, description, nameAm, descriptionAm });
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      focusFirstInvalid();
      return;
    }

    try {
      await updateCategory({
        id: category.category_id,
        data: {
          name: trimmed,
          name_am: nameAm.trim(),
          description: description.trim(),
          description_am: descriptionAm.trim(),
        },
      }).unwrap();
      toast.success("Category updated successfully.");
      onClose();
    } catch (err: any) {
      // Validation / "already exists" errors from the server go under their fields
      const fieldErrors = serverFieldErrors(err, { name: "name", description: "description", name_am: "nameAm", description_am: "descriptionAm" });
      if (fieldErrors) {
        setErrors(fieldErrors);
        focusFirstInvalid();
        return;
      }
      toast.error(err?.data?.message || "Could not update the category. Please try again.");
    }
  };

  return (
    <Dialog open={!!category} onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={handleSave} noValidate>
          <DialogHeader>
            <DialogTitle>Edit category</DialogTitle>
            <DialogDescription>
              Names appear on the public complaint form in the visitor&apos;s language. Amharic is optional —
              if it is empty, the English name is shown.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="edit-category-name" label="Name (English)" required error={errors.name} labelClassName={labelClass}>
              <Input
                value={name}
                maxLength={NAME_MAX}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError("name");
                }}
                className="h-11"
                disabled={isLoading}
              />
            </Field>

            <Field id="edit-category-name-am" label="ስም (አማርኛ)" error={errors.nameAm} labelClassName={labelClass}>
              <Input
                lang="am"
                value={nameAm}
                maxLength={NAME_MAX}
                onChange={(e) => {
                  setNameAm(e.target.value);
                  clearError("nameAm");
                }}
                placeholder="Optional"
                className="h-11"
                disabled={isLoading}
              />
            </Field>

            <Field id="edit-category-description" label="Description (English)" error={errors.description} labelClassName={labelClass}>
              <TextArea
                rows={3}
                maxLength={DESCRIPTION_MAX}
                value={description}
                onChange={(val) => {
                  setDescription(val);
                  clearError("description");
                }}
                placeholder="Optional"
                disabled={isLoading}
              />
            </Field>

            <Field id="edit-category-description-am" label="መግለጫ (አማርኛ)" error={errors.descriptionAm} labelClassName={labelClass}>
              <TextArea
                lang="am"
                rows={3}
                maxLength={DESCRIPTION_MAX}
                value={descriptionAm}
                onChange={(val) => {
                  setDescriptionAm(val);
                  clearError("descriptionAm");
                }}
                placeholder="Optional"
                disabled={isLoading}
              />
            </Field>
          </div>

          <DialogFooter className="mt-6 gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {isLoading ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
