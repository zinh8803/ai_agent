import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ButtonHTMLAttributes } from 'react';
// shadcn/ui-style composable button, kept in the repository for local ownership.
const variants = cva('button', {
  variants: {
    variant: { default: 'primary', outline: 'outline', ghost: 'ghost', destructive: 'danger' }
  },
  defaultVariants: { variant: 'default' }
});
export function Button({
  className,
  variant,
  asChild = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button';
  return <Component className={twMerge(clsx(variants({ variant }), className))} {...props} />;
}
