/** The timeline of the page: what the camera, the clock and the light do at each point of the scroll. */
import { LENGTH } from "./mark";
import type { Key } from "./math";
import { NINE, PUSHED } from "../times";

/*
 * The film's place, "tau". 0 is the hero, 1 to 9 the pinned film (1 to 6 the five
 * captions, then the night passing), 9 the morning, 10 setup, 11 the promise, 12
 * the close.
 */
export const FILM = 8;
/** Screens of scroll the film takes. The height of .film in home.css is this plus one screen. */
export const FILM_SCREENS = 7.7;
/**
 * Screens of scroll to film clock. The captions take most of a screen each, so
 * that one swipe on a touchpad does not carry past them. The night runs at an even
 * speed, so that the hours pass alike, and rests for a moment at 09:00.
 */
export const PACE: Key[] = [
  [-1, 0],
  [0, 1],
  [3.4, 5],
  // The last step is longer: the slip opens in it.
  [4.6, 6],
  [5.5, 7],
  [6.4, 8],
  [7.1, 8.75],
  [7.4, 1 + FILM],
  [FILM_SCREENS, 1 + FILM],
];
/* tau, turn, height, distance, lens, shift x, shift y, follow. The turn only ever grows, so the shot never doubles back. */
export const CAM: Key[] = [
  [0, -38, 21, 10.3, 2, 0.5, -0.33, 0],
  [1, -35, 20, 8.2, 1.95, 0.2, -0.3, 0.45],
  [2, -30, 21, 6.9, 1.9, 0.12, -0.24, 0.75],
  [3, -24, 22, 6.8, 1.9, 0.06, -0.21, 0.75],
  [4, -17, 22, 8, 1.9, -0.36, -0.2, 0.7],
  [5, -9, 20, 7.9, 1.9, -0.2, -0.3, 0.6],
  [6, 8, 16, 10.5, 1.9, -0.42, -0.32, 0.2],
  [7, 76, 13, 14, 1.9, -0.82, -0.42, 0],
  [8, 158, 11, 14.5, 1.9, -0.86, -0.46, 0],
  [9, 190, 12, 15.5, 2, -0.72, -0.6, 0],
  // The mark has done its part: the camera turns away from it and it leaves the picture for good.
  [9.7, 220, 10, 19, 2, -3.6, -0.54, 0],
  [10.4, 280, 7, 22, 2, 0, -0.5, 0],
  // From here on the lake holds the word. Its distance is set by the window, see WORD_FROM.
  // The camera faces it before it rises: from the side its first tip looks like something swimming.
  [11, 336, 5, 10, 2.4, 0, -0.42, 0],
  [11.4, 353, 4.5, 7, 3, 0, -0.42, 0],
  [12, 360, 4.5, 7, 3.2, 0, -0.42, 0],
];
/** The mark is gone after this point, and the word stands ready under water after the next. */
export const MARK_UNTIL = 9.75;
export const WORD_FROM = 10.9;
/** Where the posted slip opens and shows the message inside. */
export const OPEN = [5.3, 5.62] as const;
/** Screens of scroll into the close at which the timeline ends. The height of .close in home.css is this plus 1.2 screens. */
export const CLOSE_SCREENS = 0.8;
/** While the sun goes down behind it, the word comes up. */
export const RISE = [11.4, 11.84] as const;
/* On a phone the caption, the slip, the mark and the clock stack, so the mark keeps below the first two. */
const TALL_Y = [0.13, -0.1, -0.14, -0.1, -0.14, -0.1, -0.04, -0.04, -0.04, -0.08, -0.7, -0.6, -0.4, -0.3, -0.26];
export const TALL: Key[] = CAM.map(([t, az, el, d, foc, sx, , f], i) => [
  t,
  az,
  t > 10.9 ? 3 : el + (f > 0.4 ? 6 : 4),
  // The hero's text sits right under the mark on a phone, so it stands further back there.
  t === 0 ? 21.5 : f > 0.4 ? d * 1.7 : d * 1.75,
  foc,
  t === 9.7 ? sx : sx * 0.1,
  TALL_Y[i],
  f,
]);

/**
 * The hero's camera before the opening moves it: its distance and shift. They do
 * not depend on the window or the text, because still/first-wide.webp and
 * first-tall.webp show this very frame until the scene can be drawn. A change here,
 * to the first keys above, the light or the water needs new pictures.
 */
export const FIRST = {
  wide: { dist: 17.3, sx: 0.5, sy: -0.33 },
  phone: { dist: 24, sx: 0.05, sy: 0.2 },
} as const;

/** The stretch in which the clock runs, and can be dragged. */
export const NIGHT = [6.2, 1 + FILM] as const;
/** The time on the clock, in minutes. The film holds at 02:14 until the message is out. */
export const TIME: Key[] = [
  [NIGHT[0], PUSHED],
  [6.6, 3 * 60 + 20],
  [7.1, 4 * 60 + 45],
  [7.6, 5 * 60 + 45],
  [8, 6 * 60 + 22],
  [8.4, 7 * 60 + 8],
  [8.75, 8 * 60],
  [NIGHT[1], NINE],
  [10, 12 * 60 + 30],
  [11, 16 * 60],
  [11.35, 17 * 60 + 25],
  [11.65, 18 * 60 + 22],
  [11.82, 19 * 60 + 40],
  [12, 22 * 60 + 30],
];

/** How far the light has got. It runs back to the start under the hero, then carries the push across once. */
export const LIGHT: Key[] = [
  [0.04, LENGTH],
  [0.5, LENGTH * 0.42],
  [0.95, 0.02],
  [1.1, 0.02],
  [1.6, 1.1],
  [2.5, 4.1],
  [3.5, 7.5],
  [4.5, 11.3],
  [5, 14],
  [5.24, LENGTH],
];
