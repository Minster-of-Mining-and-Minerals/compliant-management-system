"use client";

/**
 * Shared form-field building blocks — the single standard for showing labels,
 * required markers and validation errors across the system.
 *
 *   <Field label={t("email")} required error={errors.email}>
 *     <Input value={email} onChange={...} />
 *   </Field>
 *
 * Rules (see the form validation standard):
 * - Errors appear directly under the field, never only in a toast.
 * - All errors are shown together on submit; focus moves to the first one
 *   (call `focusFirstInvalid()` after setting errors).
 * - Field errors use the `destructive` theme token, one style everywhere.
 *
 * Forms built with react-hook-form use the same look through
 * `FormLabel required` and `FormMessage` from `@/components/ui/form`.
 */

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

/* ---------- Required marker ---------- */

function RequiredMark({ className }: { className?: string }) {
  const t = useTranslations("Form");
  return (
    <>
      <span aria-hidden className={cn("text-destructive", className)}>
        *
      </span>
      <span className="sr-only">({t("required")})</span>
    </>
  );
}

/* ---------- Error message ---------- */

interface FieldMessageProps extends React.ComponentProps<"p"> {
  message?: React.ReactNode;
}

/** The one error-text style: small, destructive colour, alert icon, announced to screen readers. */
function FieldMessage({ message, className, children, ...props }: FieldMessageProps) {
  const body = message ?? children;
  if (!body) return null;

  return (
    <p
      role="alert"
      data-slot="field-message"
      className={cn("flex items-start gap-1.5 text-sm text-destructive", className)}
      {...props}
    >
      <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{body}</span>
    </p>
  );
}

/* ---------- Field wrapper ---------- */

interface FieldProps {
  label?: React.ReactNode;
  required?: boolean;
  /** Error text for this field; when set, the control is marked invalid. */
  error?: string | null;
  /** Helper text shown under the control (hidden while an error is shown). */
  description?: React.ReactNode;
  /** Use an existing id for the control; generated otherwise. */
  id?: string;
  className?: string;
  labelClassName?: string;
  /** A single form control (Input, TextArea, SelectTrigger, ...). */
  children: React.ReactElement;
}

function Field({
  label,
  required,
  error,
  description,
  id,
  className,
  labelClassName,
  children,
}: FieldProps) {
  const generatedId = React.useId();
  const childId = (children.props as { id?: string }).id;
  const controlId = id ?? childId ?? generatedId;
  const descriptionId = `${controlId}-description`;
  const messageId = `${controlId}-message`;
  const hasError = Boolean(error);
  const showDescription = Boolean(description) && !hasError;

  const describedBy =
    [showDescription ? descriptionId : null, hasError ? messageId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <Label
          htmlFor={controlId}
          data-error={hasError}
          className={cn("gap-1", labelClassName)}
        >
          {label}
          {required && <RequiredMark />}
        </Label>
      )}

      <Slot
        id={controlId}
        aria-invalid={hasError || undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
      >
        {children}
      </Slot>

      {showDescription && (
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
      <FieldMessage id={messageId} message={error ?? undefined} />
    </div>
  );
}

/* ---------- Focus helper ---------- */

/**
 * Moves focus to the first invalid control after errors are set, scrolling it
 * into view (instantly when the user prefers reduced motion).
 */
function focusFirstInvalid(container?: HTMLElement | null) {
  if (typeof window === "undefined") return;
  // Wait for React to render the aria-invalid attributes
  window.requestAnimationFrame(() => {
    const root: ParentNode = container ?? document;
    const target = root.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!target) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    target.focus({ preventScroll: true });
  });
}

export { Field, FieldMessage, RequiredMark, focusFirstInvalid };
