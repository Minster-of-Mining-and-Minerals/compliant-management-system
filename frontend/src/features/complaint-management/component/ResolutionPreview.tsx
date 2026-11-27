"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { FileUploadField } from "@/components/ui/FileUploadField";
import { useResolveComplaintMutation } from "@/redux/api/complaintResolutionApi";
import { TextArea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { firstError, rules, serverFieldErrors } from "@/utils/validation";

interface ResolutionPreviewProps {
    complaint_id: string;
    onClose?: () => void;
}

export default function ResolutionPreview({
    complaint_id,
    onClose,
}: ResolutionPreviewProps) {
    const [reason, setReason] = useState("");
    const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
    const [reasonError, setReasonError] = useState<string | undefined>();

    const [resolveIssue, { isLoading }] = useResolveComplaintMutation();

    const handleSubmit = async () => {
        // Same rule as the backend resolution validator (10–5000 characters)
        const error = firstError(
            rules.required(reason, "Resolution summary is required"),
            rules.minLength(reason, 10, "Resolution summary"),
            rules.maxLength(reason, 5000, "Resolution summary"),
        );
        setReasonError(error);
        if (error) {
            focusFirstInvalid();
            return;
        }

        try {
            await resolveIssue({
                complaint_id,
                reason: reason.trim(),
                attachment_ids: attachmentIds,
            }).unwrap();

            toast.success("Issue resolved successfully!");
            onClose?.();
        } catch (error: any) {
            // Validation / "already exists" errors from the server go under their fields
            const fieldErrors = serverFieldErrors(error, { reason: "reason" });
            if (fieldErrors) {
              setReasonError(fieldErrors.reason);
              focusFirstInvalid();
              return;
            }
            toast.error(error?.data?.message || "Failed to resolve issue.");
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 100 }}
            transition={{ duration: 0.35, ease: "easeInOut" }}
            className="dark:bg-card dark:border-border absolute top-0 right-0 w-full lg:w-[360px] bg-white border-l border-[#D5E3EC] h-full rounded-r-lg flex flex-col gap-4 shadow-lg"
        >
            <div className="dark:border-border p-6 border-b border-[#D5E3EC] bg-gradient-to-r from-golden-dark50 to-golden-dark80">
                <h2 className="text-xl font-bold text-white">Resolve Complaint</h2>
                <p className="text-white text-sm mt-1">Upload files related to the resolution</p>
            </div>
            <div className="flex flex-col px-4 gap-3">

                <Field
                    id="resolution-summary"
                    label="Summary"
                    required
                    error={reasonError}
                    description="At least 10 characters"
                    className="mt-4"
                    labelClassName="dark:text-golden-bright text-base font-semibold text-golden-dark"
                >
                    <TextArea
                        className="w-full rounded-lg p-3 text-sm"
                        placeholder="Explain how this issue was resolved"
                        value={reason}
                        maxLength={5000}
                        onChange={(val) => {
                            setReason(val);
                            setReasonError(undefined);
                        }}
                    />
                </Field>
                <span className="dark:text-golden-bright font-semibold text-golden-dark">Attachments</span>
                <FileUploadField
                    className="flex flex-col gap-1 font-bold"
                    id="resolution_attachments"
                    label="Upload files"
                    value={attachmentIds}
                    onChange={setAttachmentIds}
                    accept="image/*,.pdf,.doc,.docx"
                    multiple={true}
                    labelClass="dark:text-golden-bright text-sm  text-golden-dark "
                />


                <div className="w-full flex justify-end gap-3 mt-3">
                    <Button
                        onClick={onClose}
                        disabled={isLoading}
                        className="dark:bg-card dark:border-border dark:hover:bg-accent px-5 py-2 rounded-md bg-white border border-slate-300 text-primary hover:bg-slate-50"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={isLoading}
                        className="px-5 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 font-semibold disabled:opacity-50"
                    >
                        {isLoading ? "Submitting..." : "Confirm"}
                    </Button>

                </div>
            </div>
        </motion.div>
    );
}
