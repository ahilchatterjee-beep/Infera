import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost' | 'destructive';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  active?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'text-white border border-indigo-400/35 [background:var(--cta-gradient)] hover:[background:var(--cta-gradient-hover)] shadow-[0_0_20px_rgba(99,102,241,0.28)] active:scale-[0.98]',
  secondary:
    'bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--surface-hover)] hover:border-[var(--border-strong)] active:scale-[0.98]',
  tertiary:
    'bg-[var(--accent-soft)] text-[var(--accent-hover)] [data-theme=light]:text-[var(--accent)] border border-[var(--border-accent)] hover:bg-[rgba(129,140,248,0.22)] active:scale-[0.98]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
  destructive:
    'bg-[var(--error-soft)] text-[var(--error)] border border-[rgba(248,113,113,0.34)] hover:bg-[rgba(248,113,113,0.22)] active:scale-[0.98]',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs rounded-[6px] gap-1.5',
  sm: 'h-8 px-3 text-[13px] rounded-[8px] gap-1.5',
  md: 'h-9 px-3.5 text-sm rounded-[8px] gap-2',
  lg: 'h-10 px-4 text-sm rounded-[10px] gap-2',
  icon: 'h-8 w-8 p-0 rounded-[8px] justify-center',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'secondary',
      size = 'md',
      loading = false,
      active = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-pressed={active || undefined}
        className={cn(
          'inline-flex items-center font-medium transition-all duration-[var(--dur-hover)] select-none whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          variantClasses[variant],
          sizeClasses[size],
          active && variant === 'ghost' && 'bg-[var(--surface-selected)] text-[var(--text-primary)] border-[var(--border)]',
          active && variant === 'secondary' && 'bg-[var(--surface-selected)] border-[var(--border-accent)] text-[var(--text-primary)]',
          className
        )}
        {...props}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : leftIcon}
        {children}
        {rightIcon}
      </button>
    );
  }
);
Button.displayName = 'Button';
