import { useHandleSignInCallback } from "@logto/react";
import { useNavigate } from "react-router";
import { AppLoader } from "../components/loading";
import { PlainLayout } from "../components/Shell";
import { ErrorLine } from "../components/ui";
import { PATHS } from "../paths";

/** `/callback`: completes the Logto sign-in redirect, then returns to the app. */
export function LogtoCallback() {
  const navigate = useNavigate();
  const { error } = useHandleSignInCallback(() => navigate(PATHS.home, { replace: true }));
  if (!error) return <AppLoader />;
  return (
    <PlainLayout>
      <ErrorLine
        message="Sign-in couldn’t be completed."
        onRetry={() => navigate(PATHS.home, { replace: true })}
        retryLabel="Back to start"
      />
    </PlainLayout>
  );
}
