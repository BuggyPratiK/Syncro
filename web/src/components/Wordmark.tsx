/** The mark's route, from the outlined node to the accent one. */
export const SYNCRO_ROUTE = "M395 718.5H732.5V512H291.5V305.5H645";

/**
 * Syncro mark: a squared-off "S" route joining an outlined node (bottom left)
 * to a filled accent node (top right). Proportions follow the approved icon
 * artwork (viewBox cropped to the artwork); colors come from the theme tokens
 * so it matches in Paper and Ink.
 */
export function SyncroMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="216 232 576 576" aria-hidden="true" focusable="false">
      <path
        d={SYNCRO_ROUTE}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="45"
        strokeLinejoin="miter"
      />
      <rect
        x="238.5"
        y="651.5"
        width="134"
        height="134"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="45"
      />
      <rect x="645" y="232" width="147" height="147" fill="var(--ac)" />
    </svg>
  );
}

/** Mark and the serif "Syncro" name, sized and spaced as in the approved logo artwork. */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <SyncroMark size={compact ? 20 : 22} />
      <span className={`font-serif ${compact ? "text-[21px]" : "text-[24px]"}`}>Syncro</span>
    </span>
  );
}
