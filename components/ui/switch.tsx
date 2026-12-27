"use client"

/**
 * The portal's one toggle: a squared track with a square knob. Off is an outline, on is filled in the
 * "selected" colour (navy in light mode, the brand accent in dark mode). `tone` is for danger flags.
 * Styles live in globals.css (.lt-switch).
 */
export function Switch({ checked, onChange, disabled, busy, label, size = "md", tone, className = "" }: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  busy?: boolean
  label?: string
  size?: "md" | "sm"
  tone?: "alert" | "warn"
  className?: string
}) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} aria-busy={busy || undefined}
      disabled={disabled || busy}
      data-size={size === "sm" ? "sm" : undefined} data-tone={tone}
      onClick={() => onChange(!checked)}
      className={`lt-switch ${className}`}
    >
      <span className="lt-switch-knob" />
    </button>
  )
}
