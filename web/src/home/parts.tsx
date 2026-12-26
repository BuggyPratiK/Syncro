/** Small pieces used in several places of the landing page. */

import { useEffect, useRef, type ReactNode } from "react";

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

/** A check mark. Its stroke is drawn by the stylesheet. */
export const Tick = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2.5 7.4 5.6 10.5 11.5 3.8" pathLength={1} fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

/** Marks its element with data-in once it has scrolled into view. */
export function InView({
  as: Tag = "div",
  className,
  children,
  at = 0.3,
  rise = 0,
  label,
}: {
  as?: "div" | "section" | "ul" | "ol";
  className?: string;
  children: ReactNode;
  /** Share of the element that has to be in view. */
  at?: number;
  /** How far up the screen that part has to be, in percent from the bottom. */
  rise?: number;
  label?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.dataset.in = "";
        io.disconnect();
      },
      { threshold: at, rootMargin: `0px 0px -${rise}% 0px` },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [at, rise]);
  return (
    <Tag ref={ref as never} className={className} aria-label={label}>
      {children}
    </Tag>
  );
}
