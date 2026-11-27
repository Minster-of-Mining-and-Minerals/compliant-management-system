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
import { hasErrors, validateSectorFields, type FormErrors, serverFieldErrors } from "@/utils/validation";
import { useUpdateSectorNodeMutation } from "@/redux/api/sectorNodeApi";
import type { SectorNode } from "@/redux/types/sectorNode";

interface EditSectorModalProps {
  sector: SectorNode | null;
  onClose: () => void;
}

// Hard input limit; the full rules live in validateSectorFields (mirrors the backend)
const NAME_MAX = 255;

const labelClass = "dark:text-foreground block text-sm font-medium text-slate-700";

export default function EditSectorModal({ sector, onClose }: EditSectorModalProps) {
  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAm, setDescriptionAm] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<FormErrors<"name" | "nameAm">>({});

  const [updateSectorNode, { isLoading }] = useUpdateSectorNodeMutation();

  // Load the selected sector's current values whenever the modal opens for one
  useEffect(() => {
    if (sector) {
      setName(sector.name ?? "");
      setNameAm(sector.name_am ?? "");
      setDescription(sector.description ?? "");
      setDescriptionAm(sector.description_am ?? "");
      setIsActive(sector.is_active ?? true);
      setErrors({});
    }
  }, [sector]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sector) return;

    const trimmed = name.trim();
    const nextErrors = validateSectorFields({ name, nameAm });
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      focusFirstInvalid();
      return;
    }

    try {
      await updateSectorNode({
        id: sector.sector_node_id,
        data: {
          name: trimmed,
          name_am: nameAm.trim(),
          description: description.trim(),
          description_am: descriptionAm.trim(),
          is_active: isActive,
        },
      }).unwrap();
      toast.success("Sector updated successfully.");
      onClose();
    } catch (err: any) {
      // Validation / "already exists" errors from the server go under their fields
      const fieldErrors = serverFieldErrors(err, { name: "name", name_am: "nameAm" });
      if (fieldErrors) {
        setErrors(fieldErrors);
        focusFirstInvalid();
        return;
      }
      toast.error(err?.data?.message || "Could not update the sector. Please try again.");
    }
  };

  return (
    <Dialog open={!!sector} onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={handleSave} noValidate>
          <DialogHeader>
            <DialogTitle>Edit sector</DialogTitle>
            <DialogDescription>
              Names appear on the public pages in the visitor&apos;s language. Amharic is optional —
              if it is empty, the English name is shown.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="edit-sector-name" label="Name (English)" required error={errors.name} labelClassName={labelClass}>
              <Input
                value={name}
                maxLength={NAME_MAX}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                className="h-11"
                disabled={isLoading}
              />
            </Field>

            <Field id="edit-sector-name-am" label="ስም (አማርኛ)" error={errors.nameAm} labelClassName={labelClass}>
              <Input
                lang="am"
                value={nameAm}
                maxLength={NAME_MAX}
                onChange={(e) => {
                  setNameAm(e.target.value);
                  setErrors((prev) => ({ ...prev, nameAm: undefined }));
                }}
                placeholder="Optional"
                className="h-11"
                disabled={isLoading}
              />
            </Field>

            <Field id="edit-sector-description" label="Description (English)" labelClassName={labelClass}>
              <TextArea
                rows={3}
                value={description}
                onChange={setDescription}
                placeholder="Optional"
                disabled={isLoading}
              />
            </Field>

            <Field id="edit-sector-description-am" label="መግለጫ (አማርኛ)" labelClassName={labelClass}>
              <TextArea
                lang="am"
                rows={3}
                value={descriptionAm}
                onChange={setDescriptionAm}
                placeholder="Optional"
                disabled={isLoading}
              />
            </Field>
          </div>

          <label className="dark:text-foreground mt-4 flex items-center gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={isLoading}
              className="h-4 w-4 accent-[hsl(var(--primary))]"
            />
            Active
            <span className="dark:text-muted-foreground text-xs text-slate-500">(inactive sectors are hidden from the public forms)</span>
          </label>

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
