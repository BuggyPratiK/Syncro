/**
 * PlainLayout with the light and dark switch, for the setup screens. It is
 * separate because PlainLayout is also used by static pages, where no script
 * would make the switch work.
 */

import type { ReactNode } from "react";
import { PlainLayout } from "./PlainLayout";
import { ThemeSwitch } from "./ThemeSwitch";

export function SetupLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <PlainLayout aside={aside} corner={<ThemeSwitch />}>
      {children}
    </PlainLayout>
  );
}
