/** Small pieces used in several places of the landing page. */

/** The logo's line, from the filled node to the outlined one. */
const ROUTE = "M429 73.5H75.5V280H516.5V486.5H179";

/** The flat logo, drawn on hover by the stylesheet. The filled node takes the colour --node. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 576 576" aria-hidden="true" focusable="false">
      <path d={ROUTE} className="mark-route" pathLength={1} fill="none" stroke="currentColor" strokeWidth={45} />
      <rect x={22.5} y={419.5} width={134} height={134} fill="none" stroke="currentColor" strokeWidth={45} />
      <rect x={429} width={147} height={147} className="mark-node" />
    </svg>
  );
}

export function Brand() {
  return (
    <a href="#main" className="brand" aria-label="Syncro home">
      <Mark />
      <span>Syncro</span>
    </a>
  );
}

/** The main action. Its hollow square fills on hover, as the mark's own node does when a push arrives. */
export function Btn({ href, children, size }: { href: string; children: string; size?: "sm" | "lg" }) {
  return (
    <a className={size ? `btn btn-${size}` : "btn"} href={href}>
      {children}
      <i aria-hidden="true" />
    </a>
  );
}
