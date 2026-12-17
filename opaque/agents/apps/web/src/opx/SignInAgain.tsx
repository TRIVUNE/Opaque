import { useEffect } from "react";

import { useEnvironments } from "../state/environments";
import { opxView, tellOpx } from "./host";

/** The engine refused this page's sign-in, for example because its data was deleted: OPX opens the page with a new one. */
function AskForSignIn() {
  const { environments } = useEnvironments();
  const isRefused = environments.some(
    (environment) =>
      environment.connection.phase === "error" &&
      environment.displayUrl?.includes(window.location.host) === true,
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the window around this page
  useEffect(() => {
    if (isRefused) tellOpx({ type: "opx:sign-in" });
  }, [isRefused]);
  return null;
}

/** Only inside OPX: in a normal browser the user signs in themselves. */
export function SignInAgain() {
  return opxView === null ? null : <AskForSignIn />;
}
