import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '@/utils/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'teal' | 'outline-danger'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-700 shadow-[0_1px_0_rgb(255_255_255/0.08)_inset,0_1px_2px_rgb(16_42_58/0.2)]',
  teal: 'bg-teal text-white hover:bg-teal-700 shadow-[0_1px_2px_rgb(16_42_58/0.15)]',
  secondary: 'bg-white text-ink border border-line hover:bg-canvas hover:border-line-strong shadow-card',
  ghost: 'text-muted hover:bg-primary-50 hover:text-ink',
  danger: 'bg-danger text-white hover:bg-red-700',
  'outline-danger': 'bg-white text-danger border border-red-200 hover:bg-danger-50',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-[13px] gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-[15px] gap-2 rounded-lg',
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors duration-150 select-none',
        'disabled:cursor-not-allowed disabled:opacity-55',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: 'sm' | 'md'; variant?: 'ghost' | 'secondary' }

/** Pulsante solo icona: etichetta accessibile e tooltip nativo obbligatori */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 'md', variant = 'ghost', className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-50',
        size === 'sm' ? 'size-8' : 'size-9',
        variant === 'ghost' ? 'text-muted hover:bg-primary-50 hover:text-ink' : 'border border-line bg-white text-ink shadow-card hover:bg-canvas',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
})
