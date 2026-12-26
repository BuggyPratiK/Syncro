/**
 * Browser entry of the landing page. The production build already holds the
 * page as HTML, which is taken over here; the dev server serves an empty root.
 */

import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "../styles.css";
import { HomePage } from "./HomePage";
import "./home.css";
import lake from "./still/lake.webp";

const root = document.getElementById("root")!;
const page = (
  <StrictMode>
    <HomePage />
  </StrictMode>
);

if (root.firstElementChild) hydrateRoot(root, page);
else createRoot(root).render(page);
// Tells public/boot.js that the page does not need its plain form.
root.setAttribute("data-started", "");

// The way to the sign-in page opens on this picture. Loaded ahead, it is there with the first paint.
window.addEventListener("load", () => {
  new Image().src = lake;
});
