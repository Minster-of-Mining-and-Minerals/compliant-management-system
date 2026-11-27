import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 transition-[color,box-shadow]",
  {
    variants: {
      status: {
        resolved: "bg-green-600 text-white border-transparent dark:bg-emerald-950/60 dark:text-chart-5",
        active: "bg-green-600 text-white border-transparent dark:bg-emerald-950/60 dark:text-chart-5",
        inactive: "dark:bg-accent bg-gray-400 text-white border-transparent",
        pending: "bg-blue-400 text-white border-transparent dark:border-input dark:bg-muted dark:text-muted-foreground",
        approved: "bg-blue-600 text-white border-transparent dark:bg-blue-950/60 dark:text-blue-300",
        rejected: "bg-red-600 text-white border-transparent dark:bg-red-950/60 dark:text-destructive",
        suspended: "bg-orange-500 text-white border-transparent dark:bg-orange-950/60 dark:text-orange-300",
        outline: "border-transparent bg-background shadow-sm hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50",
        default: "bg-primary text-primary-foreground border-transparent",
        secondary: "bg-secondary text-white border-transparent dark:text-secondary-foreground",
        in_progress: "bg-yellow-500 text-white border-transparent dark:bg-sky-950/60 dark:text-sky-300",
      },
    },
    defaultVariants: {
      status: "active",
    },
  }
)


function Badge({
  className,
  status,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp

      data-slot="badge"
      className={cn(badgeVariants({ status }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
