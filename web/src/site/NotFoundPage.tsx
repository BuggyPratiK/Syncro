import { PlainLayout } from "../components/PlainLayout";
import { PATHS } from "../paths";

/** Shown for an address that does not exist, by the server and inside the app. */
export function NotFoundPage() {
  return (
    <PlainLayout>
      <h1 className="font-serif text-[38px]">Page not found</h1>
      <p className="mt-2 text-mu">This page doesn’t exist. The address may be mistyped, or the page has moved.</p>
      <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
        <a className="text-action tap-target" href={PATHS.home}>
          Start page
        </a>
        <a className="text-action tap-target" href={PATHS.docs}>
          Docs
        </a>
        <a className="text-action tap-target" href={PATHS.app}>
          Open Syncro
        </a>
      </p>
    </PlainLayout>
  );
}
