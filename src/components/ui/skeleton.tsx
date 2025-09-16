import { cn } from "@/lib/utils"

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'circle' | 'rect' | 'text'
}

function Skeleton({
  className,
  variant = 'default',
  ...props
}: SkeletonProps) {
  const baseClasses = "animate-pulse rounded-md bg-muted"
  
  const variantClasses = {
    default: "",
    circle: "rounded-full",
    rect: "rounded-none",
    text: "rounded-full h-4"
  }

  return (
    <div
      className={cn(baseClasses, variantClasses[variant], className)}
      {...props}
    />
  )
}

export { Skeleton }