/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// The state of one pane's switch between its terminal and the chat of the Claude session in it. Every effect is
// injected, so the rules are tested without a DOM, a terminal or a clock.

import { isMoving, nextFace, type Face, type FaceEvent } from './face.ts';

/** The answer to a faceFind request. */
export interface FaceFindResult {
	readonly session: string | null;
	readonly busy: boolean;
	/** The conversation is on disk: it has at least one message. */
	readonly saved: boolean;
	/** The shell is at its prompt: a typed command reaches it and not a program that is still closing. */
	readonly atPrompt: boolean;
}

/** The answer to a faceOpen request. */
export interface FaceOpenResult {
	readonly url: string;
	readonly name: string;
}

/** The effects a face switch may cause, all supplied by the pane that owns it. */
export interface FaceSwitchEffects {
	find(paneId: string): Promise<FaceFindResult>;
	open(paneId: string, session: string, again: boolean): Promise<FaceOpenResult>;
	typeText(text: string): void;
	showChat(url: string, name: string): void;
	removeChat(): void;
	notice(text: string): void;
	wait(ms: number): Promise<void>;
	changed(face: Face): void;
}

/** How many times one chat may ask for a new sign-in. */
const maxSignIns = 3;
/** The time between the two Ctrl+C that end Claude, how often it is then looked for, and how long it gets. */
const secondPressMs = 100;
const pollMs = 100;
const maxPolls = 80;

/** Switches one pane between its terminal and its Claude chat. */
export class FaceSwitch {
	private readonly paneId: string;
	private readonly effects: FaceSwitchEffects;
	private current: Face = { kind: 'terminal' };
	private disposed = false;
	private working = false;
	private signIns = 0;

	/**
	 * @param paneId The pane this switch belongs to.
	 * @param effects The injected effects and clock.
	 */
	constructor(paneId: string, effects: FaceSwitchEffects) {
		this.paneId = paneId;
		this.effects = effects;
	}

	/** The face the pane should show now. */
	get face(): Face {
		return this.current;
	}

	/** Moves through `nextFace`, so a transition that is not allowed is a no-op. */
	private move(event: FaceEvent): void {
		const next = nextFace(this.current, event);
		if (next !== this.current) {
			this.current = next;
			this.effects.changed(next);
		}
	}

	/** Shows the words and returns to the face the user was on, so the buttons work again. */
	private fail(words: string): void {
		this.move({ type: 'fail', words });
		this.effects.notice(words);
		this.move({ type: 'dismiss' });
	}

	/** Stops Claude and opens a chat of the session it was running. */
	async toChat(): Promise<void> {
		if (this.disposed || isMoving(this.current) || this.current.kind !== 'terminal') {
			return;
		}
		this.move({ type: 'toChat' });
		try {
			const found = await this.effects.find(this.paneId);
			if (this.disposed) {
				return;
			}
			if (found.session === null) {
				this.fail('No Claude session in this terminal. Start claude first.');
				return;
			}
			if (found.busy) {
				this.fail('Claude is working. Switch when it is done.');
				return;
			}
			if (!found.saved) {
				this.fail('Send Claude a message first, then switch.');
				return;
			}
			const session = found.session;
			this.effects.typeText('\x03');
			await this.effects.wait(secondPressMs);
			if (this.disposed) {
				return;
			}
			this.effects.typeText('\x03');
			let gone = false;
			for (let attempt = 0; attempt < maxPolls; attempt++) {
				const polled = await this.effects.find(this.paneId);
				if (this.disposed) {
					return;
				}
				if (polled.session === null) {
					gone = true;
					break;
				}
				await this.effects.wait(pollMs);
				if (this.disposed) {
					return;
				}
			}
			if (!gone) {
				this.fail('Claude did not stop. Close it in the terminal, then switch.');
				return;
			}
			this.move({ type: 'ended' });
			const opened = await this.effects.open(this.paneId, session, false);
			if (this.disposed) {
				return;
			}
			this.effects.showChat(opened.url, opened.name);
			this.move({ type: 'opened', session });
			this.working = false;
			this.signIns = 0;
		} catch (error) {
			if (this.disposed) {
				return;
			}
			this.fail(error instanceof Error ? error.message : String(error));
		}
	}

	/** Returns from the chat to the terminal and resumes the same session there. */
	async toTerminal(): Promise<void> {
		if (this.disposed || isMoving(this.current) || this.current.kind !== 'chat') {
			return;
		}
		if (this.working) {
			this.effects.notice('The chat is working. Switch when it is done.');
			return;
		}
		const session = this.current.session;
		this.move({ type: 'toTerminal' });
		try {
			// Claude takes a second or two to close, so a quick switch back has to wait for the shell.
			let atPrompt = false;
			for (let attempt = 0; !atPrompt && attempt < maxPolls; attempt++) {
				if (attempt > 0) {
					await this.effects.wait(pollMs);
				}
				atPrompt = (await this.effects.find(this.paneId)).atPrompt;
				if (this.disposed) {
					return;
				}
			}
			if (!atPrompt) {
				this.fail('The terminal is still busy. Switch when it shows its prompt.');
				return;
			}
			this.effects.removeChat();
			this.effects.typeText(`claude --resume ${session}\r`);
			this.move({ type: 'returned' });
			this.working = false;
		} catch (error) {
			if (this.disposed) {
				return;
			}
			this.fail(error instanceof Error ? error.message : String(error));
		}
	}

	/**
	 * Takes a message from the chat frame: its working state, or a request for a new sign-in.
	 * @param data The message's data, which may be anything the frame posted.
	 */
	async frameMessage(data: unknown): Promise<void> {
		if (this.disposed || typeof data !== 'object' || data === null) {
			return;
		}
		const value = data as Record<string, unknown>;
		if (value['type'] === 'opx:chat') {
			if (typeof value['working'] === 'boolean') {
				this.working = value['working'];
			}
			return;
		}
		if (value['type'] !== 'opx:sign-in' || isMoving(this.current) || this.current.kind !== 'chat' || this.signIns >= maxSignIns) {
			return;
		}
		const session = this.current.session;
		this.signIns++;
		try {
			const opened = await this.effects.open(this.paneId, session, true);
			if (this.disposed) {
				return;
			}
			this.effects.showChat(opened.url, opened.name);
		} catch (error) {
			if (this.disposed) {
				return;
			}
			this.fail(error instanceof Error ? error.message : String(error));
		}
	}

	/** Stops acting on messages and on work that is still on its way. */
	dispose(): void {
		this.disposed = true;
	}
}
