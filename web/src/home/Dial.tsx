import { ArrowsHorizontalIcon } from "../components/icons";
import { ARC_HEIGHT, ARC_HORIZON, NINE, PUSHED } from "./times";

function Digit({ of }: { of: number }) {
  return (
    <span className="wheel">
      <span className="wheel-in" data-wheel>
        {Array.from({ length: of + 1 }, (_, i) => (
          <i key={i}>{i % of}</i>
        ))}
      </span>
    </span>
  );
}

/**
 * The clock, and under it the sun's path over the same hours. Together they are
 * one slider. The film turns the digits, draws the path and handles the dragging.
 */
export function Dial() {
  return (
    <div
      className="dial"
      role="slider"
      tabIndex={0}
      aria-label="Time of night"
      aria-valuemin={PUSHED}
      aria-valuemax={NINE}
      aria-valuenow={PUSHED}
      aria-valuetext="02:14"
    >
      <div className="clock">
        <Digit of={10} />
        <Digit of={10} />
        <b>:</b>
        <Digit of={6} />
        <Digit of={10} />
      </div>
      <div className="arc">
        <svg height={ARC_HEIGHT} aria-hidden="true">
          <clipPath id="over">
            <rect x="-20" y="-20" width="2000" height={ARC_HORIZON + 20} />
          </clipPath>
          <path className="arc-path" />
          <path className="arc-line" />
          <circle className="arc-ring" r="6.5" />
          <g clipPath="url(#over)">
            <circle className="arc-sun" r="6.5" />
          </g>
        </svg>
        <p>
          <span data-moment />
          <span className="dial-hint">
            <ArrowsHorizontalIcon />
            Drag the clock
          </span>
        </p>
      </div>
    </div>
  );
}
