import type { CSSProperties } from "react"

/** Turns a flag emoji (two regional-indicator letters) into its ISO code, e.g. 🇯🇴 → "JO". */
export function flagCode(flag?: string): string {
  if (!flag) return ""
  const cps = Array.from(flag).map((c) => c.codePointAt(0) ?? 0)
  const letters = cps.filter((c) => c >= 0x1f1e6 && c <= 0x1f1ff).map((c) => String.fromCharCode(c - 0x1f1e6 + 65))
  return letters.length === 2 ? letters.join("") : ""
}

/** Small neutral box with the two-letter country code. `dark` is for use on the navy bands. */
export function CountryTag({ flag, dark, className = "", style }: { flag?: string; dark?: boolean; className?: string; style?: CSSProperties }) {
  const code = flagCode(flag)
  if (!code) return null
  return (
    <span aria-hidden className={`inline-flex h-[18px] min-w-[26px] shrink-0 items-center justify-center rounded-[3px] px-1 font-mono text-[11px] font-semibold leading-none tracking-wide ${className}`}
      style={dark
        ? { color: "#c9d6e8", border: "1px solid #3a5073", ...style }
        : { color: "var(--text-secondary)", background: "var(--table-header-bg)", border: "1px solid var(--card-border)", ...style }}>
      {code}
    </span>
  )
}
