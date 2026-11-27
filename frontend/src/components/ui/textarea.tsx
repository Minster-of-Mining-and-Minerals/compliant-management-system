"use client";
import React, { forwardRef } from "react";
import { cn } from "@/lib/utils";

// Native attributes (name, aria-*, required, onKeyDown, ...) are passed straight to
// <textarea>, so the shared Field / FormControl can wire up ids and error state.
type NativeTextareaProps = Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  "onChange" | "value"
>;

interface TextareaProps extends NativeTextareaProps {
  value?: string;
  /** Receives the new text (not the event), as before */
  onChange?: (value: string) => void;
  error?: boolean;
  success?: boolean;
  hint?: string;
}

const TextArea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      placeholder = "Enter your message",
      rows = 3,
      value = "",
      onChange,
      className = "",
      disabled = false,
      error = false,
      success = false,
      hint = "",
      ...rest
    },
    ref,
  ) => {
    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (onChange) onChange(e.target.value);
    };

    const textareaClasses = cn(
      "placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-muted w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
      "border-golden-dark text-gray-900 dark:border-input dark:text-foreground",
      "focus-visible:border-ring dark:focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[2px]",
      // Error state (error prop or aria-invalid) uses the destructive theme token
      "aria-invalid:border-destructive dark:aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive dark:aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/20 dark:aria-invalid:focus-visible:ring-destructive/40",
      success && !error
        ? "dark:focus-visible:ring-green-400/40 border-green-500 focus-visible:ring-green-200 focus-visible:border-green-500 dark:border-green-600"
        : "",
      disabled
        ? "opacity-40 cursor-not-allowed bg-gray-100 text-gray-500 dark:bg-muted dark:text-muted-foreground dark:border-input"
        : "",
      className,
    );

    return (
      <div className="relative">
        <textarea
          {...rest}
          ref={ref}
          rows={rows}
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          disabled={disabled}
          aria-invalid={error || rest["aria-invalid"] || undefined}
          className={textareaClasses}
        />
        {hint && (
          <p
            className={cn(
              "mt-1.5 text-xs",
              error
                ? "text-destructive"
                : success
                  ? "dark:text-green-300 text-green-500"
                  : "text-gray-500 dark:text-muted-foreground",
            )}
          >
            {hint}
          </p>
        )}
      </div>
    );
  },
);

TextArea.displayName = "TextArea";

export { TextArea };
