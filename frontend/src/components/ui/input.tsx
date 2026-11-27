import React, { forwardRef, type FC } from "react";
import { cn } from "@/lib/utils";

// Extra native attributes (autoComplete, inputMode, aria-*, onKeyDown, ...) are passed straight to <input>
type NativeInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "min" | "max" | "step" | "defaultValue"
>;

interface InputProps extends NativeInputProps {
  type?: "text" | "number" | "email" | "password" | "date" | "time" | string;
  id?: string;
  name?: string;
  defaultValue?: string;
  placeholder?: string;
  value?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  min?: string | number;
  max?: string | number;
  step?: number;
  required?: boolean;
  disabled?: boolean;
  success?: boolean;
  error?: boolean;
  hint?: string;
}

const Input: FC<InputProps> = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      type = "text",
      id,
      name,
      placeholder,
      value,
      onChange,
      className = "",
      min,
      max,
      defaultValue,
      step,
      disabled = false,
      success = false,
      error = false,
      hint,
      required = false,
      ...rest
    },
    ref
  ) => {
    // Base styles from the first Input
    let inputClasses = cn(
      "file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-muted dark:border-input dark:text-foreground border-input h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
      // Base focus for normal state
      !error && !success
        ? "focus-visible:border-ring dark:focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[2px]"
        : "",
      // Error state (error prop or aria-invalid) uses the destructive theme token
      error
        ? "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20 focus-visible:ring-[2px] dark:focus-visible:ring-destructive/40"
        : "",
      // Focus for success state
      success
        ? "dark:focus-visible:ring-green-400/40 focus-visible:ring-green-200 focus-visible:border-green-500 dark:focus-visible:border-green-600"
        : "",
      // ARIA invalid styling
      "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive dark:aria-invalid:focus-visible:border-destructive",
      className
    );

    // Add conditional styles
    if (disabled) {
      inputClasses = cn(inputClasses, "opacity-40 cursor-not-allowed");
    } else if (success) {
      inputClasses = cn(
        inputClasses,
        "dark:focus:ring-green-400/40 border-green-500 focus:ring-green-200 dark:border-green-600"
      );
    }

    return (
      <div className="relative">
        <input
          {...rest}
          aria-invalid={error || rest["aria-invalid"] || undefined}
          ref={ref}
          type={type}
          id={id}
          name={name}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          defaultValue={defaultValue}
          className={inputClasses}
          // readOnly={type === "date" || type === "time"}
        />
        {hint && (
          <p
            className={cn(
              "mt-1.5 text-xs",
              error
                ? "text-destructive"
                : success
                ? "dark:text-green-300 text-green-500"
                : "dark:text-muted-foreground text-gray-500"
            )}
          >
            {hint}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export { Input };
