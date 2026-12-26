import { useHandleSignInCallback } from "@logto/react";
import { useNavigate } from "react-router";
import { AppLoader } from "../components/loading";
import { PlainLayout } from "../components/PlainLayout";
import { ErrorLine } from "../components/ui";
import { PATHS } from "../paths";
import { takeReturnPath } from "./return-path";

/** `/callback`: completes the Logto sign-in redirect, then opens the screen the user came for. */
export function LogtoCallback() {
  const navigate = useNavigate();
  const { error } = useHandleSignInCallback(() => navigate(takeReturnPath(), { replace: true }));
  if (!error) return <AppLoader />;
  return (
    <PlainLayout>
      <ErrorLine
        message="Sign-in couldn’t be completed."
        onRetry={() => navigate(PATHS.app, { replace: true })}
        retryLabel="Back to start"
      />
    </PlainLayout>
  );
}
