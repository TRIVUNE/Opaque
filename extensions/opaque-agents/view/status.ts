/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// What a program reports about itself (`hc` reads it from the terminal) and the words the lists show for it. Pure.

/** The states a program can report. */
export type StatusState = 'idle' | 'working' | 'done' | 'blocked' | 'error';

/** A valid status of one pane. */
export interface PaneStatus {
	readonly state: StatusState;
	readonly kind?: string;
	readonly msg?: string;
	readonly progress?: number;
	readonly app?: string;
	readonly title?: string;
	/** When the status was set, in milliseconds since 1970. */
	readonly statusMs?: number;
}

/** The groups of the lists, in the order they are shown. */
export type StatusGroup = 'waiting' | 'working' | 'done' | 'idle';

const states: readonly StatusState[] = ['blocked', 'error', 'working', 'done', 'idle'];
const maxMessage = 200;
const minute = 60_000;

/** The place of a state in the order blocked, error, working, done, idle (lower comes first). */
export function sortRank(state: StatusState): number {
	return states.indexOf(state);
}

/** The group a state belongs to: blocked and error wait on the user. */
export function groupOf(state: StatusState): StatusGroup {
	return state === 'blocked' || state === 'error' ? 'waiting' : state;
}

/** Runs of control characters (newlines and tabs too) become one space; then the text is trimmed and cut. */
function oneLine(text: string, limit: number): string {
	return text.replace(/\p{Cc}+/gu, ' ').trim().slice(0, limit);
}

/** A status from the `status` field of `terminal.get` or of the `status` event; anything else is no status. */
export function parseStatus(raw: unknown, statusMs: unknown): PaneStatus | undefined {
	if (typeof raw !== 'object' || raw === null) {
		return undefined;
	}
	const fields = raw as Record<string, unknown>;
	const state = states.find(candidate => candidate === fields.state);
	if (state === undefined) {
		return undefined;
	}
	const status: { -readonly [K in keyof PaneStatus]: PaneStatus[K] } = { state };
	if (typeof fields.kind === 'string') {
		status.kind = fields.kind;
	}
	if (typeof fields.msg === 'string') {
		status.msg = oneLine(fields.msg, maxMessage);
	}
	if (typeof fields.progress === 'number' && Number.isFinite(fields.progress)) {
		status.progress = Math.min(Math.max(fields.progress, 0), 100);
	}
	if (typeof fields.app === 'string') {
		status.app = fields.app;
	}
	if (typeof fields.title === 'string') {
		status.title = oneLine(fields.title, maxMessage);
	}
	if (typeof statusMs === 'number' && Number.isFinite(statusMs)) {
		status.statusMs = statusMs;
	}
	return status;
}

/**
 * The state to show: a done status the user has seen counts as idle.
 * @param seenMs The status_ms of the done status the user saw (0 when it had none): the pane was focused, shown, and the window had focus.
 */
export function effectiveState(status: PaneStatus | undefined, seenMs: number | undefined): StatusState {
	if (status === undefined) {
		return 'idle';
	}
	return status.state === 'done' && seenMs !== undefined && seenMs === (status.statusMs ?? 0) ? 'idle' : status.state;
}

/** The CSS class of a state's mark: "need" means only that someone needs the user. */
export function markClass(state: StatusState): 'work' | 'need' | 'done' | 'idle' {
	return state === 'working' ? 'work' : state === 'blocked' || state === 'error' ? 'need' : state;
}

/** The words for a status without a message (the message itself when there is one). */
export function statusWords(status: PaneStatus): string {
	if (status.msg !== undefined && status.msg !== '') {
		return status.msg;
	}
	switch (status.state) {
		case 'blocked':
			return { permission: 'Needs permission', question: 'Has a question', auth: 'Needs sign-in' }[status.kind ?? ''] ?? 'Needs you';
		case 'error': return 'Failed';
		case 'done': return 'Done';
		case 'working': return status.progress === undefined ? 'Working' : `Working ${Math.round(status.progress)}%`;
		default: return '';
	}
}

const programNames: Readonly<Record<string, string>> = {
	powershell: 'PowerShell', pwsh: 'PowerShell', cmd: 'Command Prompt', claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode',
};

/** The name of a foreground program as people write it. */
export function programName(name: string | undefined): string {
	const bare = (name ?? '').trim().replace(/\.exe$/iu, '');
	return programNames[bare.toLowerCase()] ?? bare;
}

/** How long ago a status was set: "now", "4 min", "2 h", "3 d"; nothing without a status. */
export function ageText(statusMs: number | undefined, now: number): string {
	if (statusMs === undefined) {
		return '';
	}
	const minutes = Math.floor((now - statusMs) / minute);
	if (minutes < 1) {
		return 'now';
	}
	if (minutes < 60) {
		return `${minutes} min`;
	}
	const hours = Math.floor(minutes / 60);
	return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}

/** The text of the activity button. */
export function countsText(waiting: number, working: number): string {
	const parts = [waiting > 0 ? `${waiting} waiting` : '', working > 0 ? `${working} working` : ''].filter(part => part !== '');
	return parts.length === 0 ? 'Activity' : parts.join(', ');
}

/** What the lists show of one pane. */
export interface PaneSummary {
	readonly id: string;
	readonly name: string;
	/** "program  folder". */
	readonly subtitle: string;
	/** The state to show: a done status the user has seen is idle. */
	readonly state: StatusState;
	readonly status?: PaneStatus;
	/** The foreground program as people write it ("Claude Code"). */
	readonly program?: string;
	/** The foreground program as the terminal names it, for its icon. */
	readonly programKey?: string;
	/** The last part of the working folder. */
	readonly folder?: string;
}

const groupTitles: ReadonlyArray<readonly [StatusGroup, string]> = [
	['waiting', 'Waiting for you'], ['working', 'Working'], ['done', 'Done'], ['idle', 'Idle'],
];

/** The panes by group, in the order of the groups. A group keeps the order given; "Waiting on you" shows blocked before error. */
export function activityGroups(panes: readonly PaneSummary[]): Array<{ group: StatusGroup; title: string; panes: PaneSummary[] }> {
	return groupTitles
		.map(([group, title]) => {
			const members = panes.filter(pane => groupOf(pane.state) === group);
			return { group, title, panes: group === 'waiting' ? members.sort((a, b) => sortRank(a.state) - sortRank(b.state)) : members };
		})
		.filter(entry => entry.panes.length > 0);
}

/** The pane of the list that waits first (blocked before error), if any waits. */
export function firstWaiting(panes: readonly PaneSummary[]): PaneSummary | undefined {
	return activityGroups(panes).find(entry => entry.group === 'waiting')?.panes[0];
}

/** The time column of a row: the percentage of a working pane that reports one, else the age of its status. */
export function rowTime(pane: PaneSummary, now: number): string {
	const progress = pane.status?.progress;
	return pane.state === 'working' && progress !== undefined ? `${Math.round(progress)}%` : ageText(pane.status?.statusMs, now);
}

/** The words at the right of a row's first line, and the tone that colours them. */
export interface RowState {
	readonly text: string;
	readonly tone: 'need' | 'fail' | 'work' | 'done' | 'age';
}

/** The state word of a row: "Waiting for you", "Failed", "Working" (with a percentage when there is one), "Done", else the age. */
export function rowState(pane: PaneSummary, now: number): RowState {
	switch (pane.state) {
		case 'blocked': return { text: 'Waiting for you', tone: 'need' };
		case 'error': return { text: 'Failed', tone: 'fail' };
		case 'working': {
			const progress = pane.status?.progress;
			return { text: progress === undefined ? 'Working' : `Working ${Math.round(progress)}%`, tone: 'work' };
		}
		case 'done': return { text: 'Done', tone: 'done' };
		default: return { text: ageText(pane.status?.statusMs, now), tone: 'age' };
	}
}

/** The third line of a row, left side: the agent's message while it waits or works, else the program's name. */
export function rowLine(pane: PaneSummary): string {
	const { state, status } = pane;
	if (status !== undefined && groupOf(state) === 'waiting') {
		return statusWords(status);
	}
	if (state === 'working' && status?.msg) {
		return status.msg;
	}
	// A pane named after its program (the program's own title) would say it twice.
	return pane.program !== undefined && pane.program === pane.name ? '' : pane.program ?? pane.subtitle;
}
