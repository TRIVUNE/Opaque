import { useAtomCommand } from "../state/use-atom-command";
import {
	isAtomCommandInterrupted,
	squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { T } from "gt-react";

import { Button } from "../components/ui/button";
import { SidebarInset } from "../components/ui/sidebar";
import { agentSessionImport } from "../state/agentSessions";
import { useProjects } from "../state/entities";
import { useEnvironment } from "../state/environments";
import { isSameFolder } from "./host";

/** How long the folder may take to become a project: OPX adds it while this page loads. */
const projectTimeoutMs = 30_000;

/**
 * The first page of a chat pane: it takes over the Claude Code session a terminal had, then shows its chat.
 * Permissions start at "approval required", as in the terminal, and not at T3's full access for imports.
 */
export function OpenSession({
	folder,
	session,
}: {
	readonly folder: string;
	readonly session: string;
}) {
	const projects = useProjects();
	const importSession = useAtomCommand(agentSessionImport, { reportFailure: false });
	const router = useRouter();
	const [attempt, setAttempt] = useState(0);
	const [problem, setProblem] = useState<string | null>(null);
	const startedRef = useRef<number | null>(null);
	const project =
		projects.find(
			(candidate) => candidate.archivedAt == null && isSameFolder(candidate.workspaceRoot, folder),
		) ?? null;

	// A project also comes from the page's cache, before its computer is connected: a request then fails at once.
	const environment = useEnvironment(project?.environmentId ?? null);
	const isConnected = environment?.connection.phase === "connected";

	// oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the folder of a pane becomes a project outside this page
	useEffect(() => {
		if (project !== null && isConnected) return;
		const timer = setTimeout(
			() =>
				setProblem(
					project === null
						? "OPX could not open this folder as a project."
						: "The chat could not connect.",
				),
			projectTimeoutMs,
		);
		return () => clearTimeout(timer);
	}, [isConnected, project, attempt]);

	// oxlint-disable-next-line t3code/no-unreasoned-state-sync -- imports the session once for each attempt, then leaves this page
	useEffect(() => {
		if (project === null || !isConnected || startedRef.current === attempt) return;
		startedRef.current = attempt;
		void importSession({
			environmentId: project.environmentId,
			input: {
				projectId: project.id,
				providerSessionId: session,
				runtimeMode: "approval-required",
			},
		}).then((result) => {
			if (result._tag === "Success") {
				const threadId = result.value.threadId;
				if (threadId === undefined) {
					setProblem("Claude Code has no saved conversation for this terminal yet.");
					return;
				}
				setProblem(null);
				void router.navigate({
					to: "/$environmentId/$threadId",
					params: { environmentId: project.environmentId, threadId },
					replace: true,
				});
			} else if (!isAtomCommandInterrupted(result)) {
				const cause = squashAtomCommandFailure(result);
				setProblem(cause instanceof Error ? cause.message : "The chat could not be opened.");
			}
		});
	}, [attempt, importSession, isConnected, project, router, session]);

	return (
		<SidebarInset role="main" className="h-dvh min-h-0 overflow-hidden">
			<div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground text-sm">
				{problem === null ? (
					<p role="status">
						<T>Opening the chat...</T>
					</p>
				) : (
					<>
						<p role="alert">{problem}</p>
						<Button
							size="sm"
							onClick={() => {
								setProblem(null);
								setAttempt((current) => current + 1);
							}}
						>
							<T>Try Again</T>
						</Button>
					</>
				)}
			</div>
		</SidebarInset>
	);
}
