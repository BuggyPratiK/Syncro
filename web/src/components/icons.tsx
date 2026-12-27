/**
 * Interface icons, inlined from Phosphor Icons (regular weight, MIT licence)
 * so the site ships only the few paths it uses and needs no package.
 * They draw in currentColor and are decorative: the control next to them
 * carries the accessible name.
 *
 * Some are drawn as lines where Phosphor has outlines. They look the same, and
 * their parts have class names, so that the landing page can move them.
 */

import { useId, type ReactNode, type Ref, type SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & { size?: number; ref?: Ref<SVGSVGElement> };

function Icon({ size = 16, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

const LINE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 16,
} as const;

export function GithubLogoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M208.31,75.68A59.78,59.78,0,0,0,202.93,28,8,8,0,0,0,196,24a59.75,59.75,0,0,0-48,24H124A59.75,59.75,0,0,0,76,24a8,8,0,0,0-6.93,4,59.78,59.78,0,0,0-5.38,47.68A58.14,58.14,0,0,0,56,104v8a56.06,56.06,0,0,0,48.44,55.47A39.8,39.8,0,0,0,96,192v40a8,8,0,0,0,16,0V192a24,24,0,0,1,48,0v40a8,8,0,0,0,16,0V192a39.8,39.8,0,0,0-8.44-24.53A56.06,56.06,0,0,0,216,112v-8A58.14,58.14,0,0,0,208.31,75.68ZM200,112a40,40,0,0,1-40,40H112a40,40,0,0,1-40-40v-8a41.74,41.74,0,0,1,6.9-22.48A8,8,0,0,0,80,73.83a43.81,43.81,0,0,1,.79-33.58,43.88,43.88,0,0,1,32.32,20.06A8,8,0,0,0,119.82,64h32.35a8,8,0,0,0,6.74-3.69,43.87,43.87,0,0,1,32.32-20.06A43.81,43.81,0,0,1,192,73.83a8.09,8.09,0,0,0,1,7.65A41.72,41.72,0,0,1,200,104Z" />
      <path {...LINE} className="icon-tail" d="M104,208H72a32,32,0,0,1-32-32,32,32,0,0,0-32-32" />
    </Icon>
  );
}

export function DiscordLogoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <g className="icon-eyes">
        <circle cx="92" cy="140" r="12" />
        <circle cx="164" cy="140" r="12" />
      </g>
      <path
        {...LINE}
        d="M153.44,73.69l5-19.63a8.1,8.1,0,0,1,9.21-6L203.69,54A8.08,8.08,0,0,1,210.23,60l29.53,116.37a8,8,0,0,1-4.55,9.24l-67,29.7a8.15,8.15,0,0,1-11-4.56L147,183.06"
      />
      <path
        {...LINE}
        d="M102.56,73.69l-5-19.63a8.1,8.1,0,0,0-9.21-6L52.31,54A8.08,8.08,0,0,0,45.77,60L16.24,176.35a8,8,0,0,0,4.55,9.24l67,29.7a8.15,8.15,0,0,0,11-4.56L109,183.06"
      />
      <path {...LINE} d="M80,78.31A178.94,178.94,0,0,1,128,72a178.94,178.94,0,0,1,48,6.31" />
      <path {...LINE} d="M176,177.69A178.94,178.94,0,0,1,128,184a178.94,178.94,0,0,1-48-6.31" />
    </Icon>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M120,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm72,88a64,64,0,1,1-64-64A64.07,64.07,0,0,1,192,128Zm-16,0a48,48,0,1,0-48,48A48.05,48.05,0,0,0,176,128ZM58.34,69.66A8,8,0,0,0,69.66,58.34l-16-16A8,8,0,0,0,42.34,53.66Zm0,116.68-16,16a8,8,0,0,0,11.32,11.32l16-16a8,8,0,0,0-11.32-11.32ZM192,72a8,8,0,0,0,5.66-2.34l16-16a8,8,0,0,0-11.32-11.32l-16,16A8,8,0,0,0,192,72Zm5.66,114.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32-11.32ZM48,128a8,8,0,0,0-8-8H16a8,8,0,0,0,0,16H40A8,8,0,0,0,48,128Zm80,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V216A8,8,0,0,0,128,208Zm112-88H216a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16Z" />
    </Icon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M233.54,142.23a8,8,0,0,0-8-2,88.08,88.08,0,0,1-109.8-109.8,8,8,0,0,0-10-10,104.84,104.84,0,0,0-52.91,37A104,104,0,0,0,136,224a103.09,103.09,0,0,0,62.52-20.88,104.84,104.84,0,0,0,37-52.91A8,8,0,0,0,233.54,142.23ZM188.9,190.34A88,88,0,0,1,65.66,67.11a89,89,0,0,1,31.4-26A106,106,0,0,0,96,56,104.11,104.11,0,0,0,200,160a106,106,0,0,0,14.92-1.06A89,89,0,0,1,188.9,190.34Z" />
    </Icon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z" />
    </Icon>
  );
}

/**
 * Eye that is crossed out while `slashed`. The slash is a stroke that draws
 * from the top-left to the bottom-right (and retracts the same way), and a
 * mask cuts a matching gap into the eye as it goes, so the finished glyph
 * reads like Phosphor's EyeSlash. The animation lives in styles.css.
 */
export function EyeToggleIcon({ slashed, ...props }: IconProps & { slashed: boolean }) {
  const mask = useId();
  return (
    <Icon {...props} className="eye-toggle" data-slashed={slashed || undefined}>
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
        <rect width="256" height="256" fill="white" />
        <path
          className="eye-slash"
          d="M48,40 208,216"
          pathLength={1}
          fill="none"
          stroke="black"
          strokeWidth={48}
        />
      </mask>
      <path
        mask={`url(#${mask})`}
        d="M247.31,124.76c-.35-.79-8.82-19.58-27.65-38.41C194.57,61.26,162.88,48,128,48S61.43,61.26,36.34,86.35C17.51,105.18,9,124,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208s66.57-13.26,91.66-38.34c18.83-18.83,27.3-37.61,27.65-38.4A8,8,0,0,0,247.31,124.76ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.47,133.47,0,0,1,25,128,133.33,133.33,0,0,1,48.07,97.25C70.33,75.19,97.22,64,128,64s57.67,11.19,79.93,33.25A133.46,133.46,0,0,1,231.05,128C223.84,141.46,192.43,192,128,192Zm0-112a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Z"
      />
      <path
        className="eye-slash"
        d="M48,40 208,216"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={16}
      />
    </Icon>
  );
}

export function QuestionIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M140,180a12,12,0,1,1-12-12A12,12,0,0,1,140,180ZM128,72c-22.06,0-40,16.15-40,36v4a8,8,0,0,0,16,0v-4c0-11,10.77-20,24-20s24,9,24,20-10.77,20-24,20a8,8,0,0,0-8,8v8a8,8,0,0,0,16,0v-.72c18.24-3.35,32-17.9,32-35.28C168,88.15,150.06,72,128,72Zm104,56A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z" />
    </Icon>
  );
}

export function ArrowClockwiseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M240,56v48a8,8,0,0,1-8,8H184a8,8,0,0,1,0-16H211.4L184.81,71.64l-.25-.24a80,80,0,1,0-1.67,114.78,8,8,0,0,1,11,11.63A95.44,95.44,0,0,1,128,224h-1.32A96,96,0,1,1,195.75,60L224,85.8V56a8,8,0,1,1,16,0Z" />
    </Icon>
  );
}

export function GitCommitIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M248,120H183.42a56,56,0,0,0-110.84,0H8a8,8,0,0,0,0,16H72.58a56,56,0,0,0,110.84,0H248a8,8,0,0,0,0-16ZM128,168a40,40,0,1,1,40-40A40,40,0,0,1,128,168Z" />
    </Icon>
  );
}

export function GitPullRequestIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M104,64A32,32,0,1,0,64,95v66a32,32,0,1,0,16,0V95A32.06,32.06,0,0,0,104,64ZM56,64A16,16,0,1,1,72,80,16,16,0,0,1,56,64ZM88,192a16,16,0,1,1-16-16A16,16,0,0,1,88,192Zm120-31V110.63a23.85,23.85,0,0,0-7-17L163.31,56H192a8,8,0,0,0,0-16H144a8,8,0,0,0-8,8V96a8,8,0,0,0,16,0V67.31L189.66,105a8,8,0,0,1,2.34,5.66V161a32,32,0,1,0,16,0Zm-8,47a16,16,0,1,1,16-16A16,16,0,0,1,200,208Z" />
    </Icon>
  );
}

export function XLogoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path {...LINE} d="M48,40H96L208,216H160Z" />
      <path {...LINE} className="icon-arm" pathLength={1} d="M148,106L208,40" />
      <path {...LINE} className="icon-arm" pathLength={1} d="M108,150L48,216" />
    </Icon>
  );
}

export function EnvelopeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path {...LINE} d="M32,56H224V192a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8Z" />
      <path {...LINE} className="icon-flap" d="M224,56L128,144L32,56" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect {...LINE} x="40" y="88" width="176" height="128" rx="8" />
      <path {...LINE} className="icon-shackle" d="M88,88V56a40,40,0,0,1,80,0V88" />
    </Icon>
  );
}

export function SkipForwardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M200,32a8,8,0,0,0-8,8v69.23L72.43,34.45A15.95,15.95,0,0,0,48,47.88V208.12a16,16,0,0,0,24.43,13.43L192,146.77V216a8,8,0,0,0,16,0V40A8,8,0,0,0,200,32ZM64,207.93V48.05l127.84,80Z" />
    </Icon>
  );
}

export function ArrowsHorizontalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M237.66,133.66l-32,32a8,8,0,0,1-11.32-11.32L212.69,136H43.31l18.35,18.34a8,8,0,0,1-11.32,11.32l-32-32a8,8,0,0,1,0-11.32l32-32a8,8,0,0,1,11.32,11.32L43.31,120H212.69l-18.35-18.34a8,8,0,0,1,11.32-11.32l32,32A8,8,0,0,1,237.66,133.66Z" />
    </Icon>
  );
}

/** Phosphor ArrowsSplit, turned to run from left to right. */
export function SplitIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <g className="icon-split">
        <path transform="rotate(-90 128 128)" d="M229.66,189.66l-32,32a8,8,0,0,1-11.32,0l-32-32a8,8,0,0,1,11.32-11.32L184,196.69V139.31l-56-56-56,56v57.38l18.34-18.35a8,8,0,0,1,11.32,11.32l-32,32a8,8,0,0,1-11.32,0l-32-32a8,8,0,0,1,11.32-11.32L56,196.69V136a8,8,0,0,1,2.34-5.66L120,68.69V24a8,8,0,0,1,16,0V68.69l61.66,61.65A8,8,0,0,1,200,136v60.69l18.34-18.35a8,8,0,0,1,11.32,11.32Z" />
      </g>
    </Icon>
  );
}

export function CaretDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z" />
    </Icon>
  );
}

export function PulseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M240,128a8,8,0,0,1-8,8H204.94l-37.78,75.58A8,8,0,0,1,160,216h-.4a8,8,0,0,1-7.08-5.14L95.35,60.76,63.28,131.31A8,8,0,0,1,56,136H24a8,8,0,0,1,0-16H50.85L88.72,36.69a8,8,0,0,1,14.76.46l57.51,151,31.85-63.71A8,8,0,0,1,200,120h32A8,8,0,0,1,240,128Z" />
    </Icon>
  );
}

/**
 * Phosphor Pause, split into its two bars so they can be drawn one after the
 * other. Beside "Inactive", in the slot the pulse mark uses for "Active", so
 * a status change never shifts the line. With `drawn`, set only after a
 * confirmed deactivation, the bars draw top to bottom (styles.css).
 */
export function PauseMark({ drawn = false }: { drawn?: boolean }) {
  return (
    <span className="pause-mark" data-drawn={drawn || undefined} aria-hidden="true">
      <Icon size={16}>
        <path
          className="pause-bar"
          d="M96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48A16,16,0,0,0,96,32Zm0,176H56V48H96Z"
        />
        <path
          className="pause-bar"
          d="M200,32H160a16,16,0,0,0-16,16V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,200,32Zm0,176H160V48h40Z"
        />
      </Icon>
    </span>
  );
}

/**
 * Crossed-out bell: notifications are not being sent. It rests crossed out;
 * with `drawn` (only after a confirmed save made it so) the slash draws from
 * the top-left to the bottom-right while a mask opens the matching gap in the
 * bell, the same movement as the webhook field's eye. Decorative: the text
 * beside it carries the meaning.
 */
export function BellSlashMark({ drawn = false, size = 14 }: { drawn?: boolean; size?: number }) {
  const mask = useId();
  return (
    <span className="bell-slash" data-drawn={drawn || undefined} aria-hidden="true">
      <Icon size={size}>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
          <rect width="256" height="256" fill="white" />
          <path
            className="bell-slash-line"
            d="M48,40 208,216"
            pathLength={1}
            fill="none"
            stroke="black"
            strokeWidth={48}
          />
        </mask>
        <path
          mask={`url(#${mask})`}
          d="M221.8,175.94C216.25,166.38,208,139.33,208,104a80,80,0,1,0-160,0c0,35.34-8.26,62.38-13.81,71.94A16,16,0,0,0,48,200H88.81a40,40,0,0,0,78.38,0H208a16,16,0,0,0,13.8-24.06ZM128,216a24,24,0,0,1-22.62-16h45.24A24,24,0,0,1,128,216ZM48,184c7.7-13.24,16-43.92,16-80a64,64,0,1,1,128,0c0,36.05,8.28,66.73,16,80Z"
        />
        <path
          className="bell-slash-line"
          d="M48,40 208,216"
          pathLength={1}
          fill="none"
          stroke="currentColor"
          strokeWidth={16}
        />
      </Icon>
    </span>
  );
}

/**
 * Pulse icon beside an "Active" routing choice. While `running`, an accent dot
 * travels the trace left to right, like a heart monitor, to say notifications
 * flow. It is decorative: the radio label carries the meaning. With reduced
 * motion the dot is not drawn (styles.css).
 */
export function PulseMark({ running }: { running: boolean }) {
  return (
    <span className="pulse-mark" data-running={running || undefined} aria-hidden="true">
      <PulseIcon size={16} />
      {running ? <span className="pulse-dot" /> : null}
    </span>
  );
}
