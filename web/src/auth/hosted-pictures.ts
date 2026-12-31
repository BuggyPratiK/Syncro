/**
 * The pictures of the hosted sign-in page (branding/logto-sign-in.css). That page
 * takes a few seconds to open, so the page before it already asks for them. Both
 * are on the same site, so the browser can use its copies again.
 */
const PICTURES = ["/sign-in.webp", "/hosted/owl-head.webp", "/hosted/owl-body.webp"];
/** Phones have no fog around the form. */
const FOG = [
  "/hosted/fog-top-back.webp",
  "/hosted/fog-top-front.webp",
  "/hosted/fog-bottom-back.webp",
  "/hosted/fog-bottom-front.webp",
];

export function loadHostedPictures(): void {
  const wide = window.innerWidth >= 640;
  for (const src of wide ? [...PICTURES, ...FOG] : PICTURES) {
    const image = new Image();
    // The request that opens the hosted page goes first.
    image.fetchPriority = "low";
    image.src = src;
  }
}
