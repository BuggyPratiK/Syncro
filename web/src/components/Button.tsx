/**
 * Button primitive for the dashboard's actions: filled, outlined, destructive
 * and underlined text actions.
 *
 * `pending` marks a write in flight: the label and width stay as they are, a
 * progress rule runs along the bottom edge (styles.css), and clicks are
 * ignored. The button uses aria-disabled rather than the native disabled
 * attribute while pending, so it keeps keyboard focus instead of dropping it
 * to the page. `disabled` is for controls that cannot be used at all.
 */

import type { ButtonHTMLAttributes, MouseEvent } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "text";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-danger",
  text: "text-action",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  pending?: boolean;
}

export function Button({
  variant = "primary",
  pending = false,
  type = "button",
  className,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // Also cancels a form submission while the previous one is still running.
    if (pending) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      {...rest}
      type={type}
      className={className ? `${VARIANT_CLASS[variant]} ${className}` : VARIANT_CLASS[variant]}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={handleClick}
    >
      {children}
    </button>
  );
}
