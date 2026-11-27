import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:h-4 [&_svg]:w-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // Solid action colors come from the active theme.
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        accent: "bg-golden-deep text-white hover:bg-golden-deep/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90",
        destructive:
          "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600/30 dark:bg-destructive dark:text-destructive-foreground dark:hover:bg-destructive/90 dark:focus-visible:ring-destructive/40",
        outline:
          "border border-slate-300 bg-white text-primary shadow-sm hover:bg-slate-50 hover:text-primary dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-muted dark:hover:text-foreground",
        secondary:
          "bg-slate-100 text-primary hover:bg-slate-200 dark:bg-secondary dark:text-secondary-foreground dark:hover:bg-muted",
        ghost:
          "text-primary hover:bg-slate-100 hover:text-primary dark:text-foreground dark:hover:bg-muted dark:hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md gap-1.5 px-3",
        lg: "h-10 rounded-md px-6",
        icon: "h-9 w-9",
        "icon-sm": "h-8 w-8",
        "icon-lg": "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
