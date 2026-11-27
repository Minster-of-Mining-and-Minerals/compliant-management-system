"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { XIcon } from "lucide-react";
import {
    useCreateComplaintCategoryMutation,
} from "@/redux/api/complaintCategoryApi";
import { CreateComplaintCategoryPayload } from "@/redux/types/complaintCategory";
import { TextArea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { hasErrors, validateCategoryFields, type FormErrors, serverFieldErrors } from "@/utils/validation";

type CategoryField = "name" | "description" | "nameAm" | "descriptionAm";
const labelClass = "dark:text-golden-bright text-sm font-medium text-golden-dark";

interface CreateComplaintCategoryModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export const CreateComplaintCategoryModal: React.FC<
    CreateComplaintCategoryModalProps
> = ({ isOpen, onClose }) => {
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    // Amharic name/description — optional, the public pages fall back to English
    const [nameAm, setNameAm] = useState("");
    const [descriptionAm, setDescriptionAm] = useState("");
    const [type, setType] = useState<"internal" | "external">("internal");
    const [errors, setErrors] = useState<FormErrors<CategoryField>>({});

    const clearError = (field: CategoryField) =>
        setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));


    const [createCategory, { isLoading }] =
        useCreateComplaintCategoryMutation();

    const handleSubmit = async () => {
        const nextErrors = validateCategoryFields({ name, description, nameAm, descriptionAm });
        setErrors(nextErrors);
        if (hasErrors(nextErrors)) {
            focusFirstInvalid();
            return;
        }

        const payload: CreateComplaintCategoryPayload = {
            name: name.trim(),
            type,
            ...(description && { description: description.trim() }),
            ...(nameAm.trim() && { name_am: nameAm.trim() }),
            ...(descriptionAm.trim() && { description_am: descriptionAm.trim() }),
        };

        try {
            await createCategory(payload).unwrap();
            toast.success("Complaint category created successfully");
            handleClose();
        } catch (error: any) {
            // Validation / "already exists" errors from the server go under their fields
            const fieldErrors = serverFieldErrors(error, { name: "name", description: "description", name_am: "nameAm", description_am: "descriptionAm" });
            if (fieldErrors) {
              setErrors(fieldErrors);
              focusFirstInvalid();
              return;
            }
            toast.error(
                error?.data?.message || "Failed to create complaint category"
            );
        }
    };

    const handleClose = () => {
        setName("");
        setDescription("");
        setNameAm("");
        setDescriptionAm("");
        setErrors({});
        onClose();
    };

    const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget) handleClose();
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onClick={handleBackdropClick}
        >
            <div className="dark:bg-card bg-white p-6 rounded-2xl w-full max-w-[500px] shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-semibold text-primary">
                        Create Complaint Category
                    </h2>
                    <button
                        onClick={handleClose}
                        className="dark:hover:text-muted-foreground text-primary hover:text-gray-600 transition"
                    >
                        <XIcon className="w-6 h-6 cursor-pointer" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex flex-col space-y-4">
                    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="w-full">
                            <Select
                                value={type}
                                onValueChange={(val) => setType(val as "internal" | "external")}
                            >
                                <Field label="Category Type" required labelClassName={labelClass}>
                                    <SelectTrigger className="dark:bg-card w-full h-12 border border-golden-dark focus:ring focus:ring-golden-dark focus:border-transparent rounded-md transition-all duration-200 outline-none px-4 py-3 text-primary bg-white">
                                        <SelectValue placeholder="Select Category Type" />
                                    </SelectTrigger>
                                </Field>

                                <SelectContent className="dark:bg-card text-primary bg-white">
                                    <SelectItem value="internal">Internal</SelectItem>
                                    <SelectItem value="external">External</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <Field label="Category Name (English)" required error={errors.name} labelClassName={labelClass}>
                            <Input
                                value={name}
                                onChange={(e) => {
                                    setName(e.target.value);
                                    clearError("name");
                                }}
                                placeholder="e.g. Service Delay"
                                className="h-12 border border-golden-dark px-4 rounded-md focus:ring focus:ring-golden-dark"
                            />
                        </Field>
                    </div>

                    <Field
                        id="category-name-am"
                        label={<>ስም (አማርኛ) <span className="dark:text-muted-foreground font-normal text-gray-500">— optional</span></>}
                        error={errors.nameAm}
                        labelClassName={labelClass}
                    >
                        <Input
                            lang="am"
                            value={nameAm}
                            onChange={(e) => {
                                setNameAm(e.target.value);
                                clearError("nameAm");
                            }}
                            placeholder="ለምሳሌ፦ የአገልግሎት መዘግየት"
                            className="border border-golden-dark px-4 rounded-md focus:ring focus:ring-golden-dark"
                        />
                    </Field>

                    <Field label="Description (English)" error={errors.description} labelClassName={labelClass}>
                        <TextArea
                            rows={3}
                            value={description}
                            onChange={(val) => {
                                setDescription(val);
                                clearError("description");
                            }}
                            placeholder="Optional description"
                            className="border border-golden-dark px-4 rounded-md focus:ring focus:ring-golden-dark"
                        />
                    </Field>

                    <Field
                        id="category-description-am"
                        label={<>መግለጫ (አማርኛ) <span className="dark:text-muted-foreground font-normal text-gray-500">— optional</span></>}
                        error={errors.descriptionAm}
                        labelClassName={labelClass}
                    >
                        <TextArea
                            lang="am"
                            rows={3}
                            value={descriptionAm}
                            onChange={(val) => {
                                setDescriptionAm(val);
                                clearError("descriptionAm");
                            }}
                            placeholder="Optional"
                            className="border border-golden-dark px-4 rounded-md focus:ring focus:ring-golden-dark"
                        />
                    </Field>
                </div>

                {/* Footer */}
                <div className="flex justify-end space-x-3 mt-6 pt-4 border-t">
                    <Button variant="outline" onClick={handleClose}>
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={isLoading}
                        className="min-w-28"
                    >
                        {isLoading ? "Creating..." : "Create"}
                    </Button>
                </div>
            </div>
        </div>
    );
};
