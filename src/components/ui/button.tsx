import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-11 whitespace-nowrap items-center justify-center gap-2 rounded-full px-5 text-headline transition-[transform,opacity] duration-150 ease-out active:scale-[0.98] active:opacity-90 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        destructive: "bg-destructive text-white",
        outline: "border bg-card text-label",
        secondary: "bg-secondary text-tint",
        ghost: "text-tint hover:bg-accent",
        link: "min-h-0 p-0 text-tint underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[50px]",
        sm: "h-9 min-h-9 px-3 text-subhead",
        lg: "h-12 px-6",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({ className, variant, size, asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
