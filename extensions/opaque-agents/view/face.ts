/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** The visible face of a pane that can switch between terminal and chat. */
export type Face =
	| { kind: 'terminal' }
	| { kind: 'ending' }
	| { kind: 'opening' }
	| { kind: 'chat'; session: string }
	| { kind: 'returning'; session: string }
	| { kind: 'failed'; words: string; back: 'terminal' | 'chat'; session?: string };

/** An event that may move a pane between faces. */
export type FaceEvent =
	| { type: 'toChat' }
	| { type: 'ended' }
	| { type: 'opened'; session: string }
	| { type: 'toTerminal' }
	| { type: 'returned' }
	| { type: 'fail'; words: string }
	| { type: 'dismiss' };

/**
 * Computes the next face. Returns the same object for transitions that are not
 * allowed, so callers can detect no-ops by identity.
 */
export function nextFace(face: Face, event: FaceEvent): Face {
	if (event.type === 'fail') {
		if (face.kind === 'ending' || face.kind === 'opening') {
			return { kind: 'failed', words: event.words, back: 'terminal' };
		}
		if (face.kind === 'returning') {
			return { kind: 'failed', words: event.words, back: 'chat', session: face.session };
		}
		return face;
	}

	if (event.type === 'dismiss') {
		if (face.kind === 'failed') {
			if (face.back === 'terminal') {
				return { kind: 'terminal' };
			}
			if (face.session !== undefined) {
				return { kind: 'chat', session: face.session };
			}
		}
		return face;
	}

	if (event.type === 'toChat') {
		if (face.kind === 'terminal') {
			return { kind: 'ending' };
		}
		if (face.kind === 'failed' && face.back === 'terminal') {
			return { kind: 'ending' };
		}
		return face;
	}

	if (event.type === 'ended') {
		if (face.kind === 'ending') {
			return { kind: 'opening' };
		}
		return face;
	}

	if (event.type === 'opened') {
		if (face.kind === 'opening') {
			return { kind: 'chat', session: event.session };
		}
		return face;
	}

	if (event.type === 'toTerminal') {
		if (face.kind === 'chat') {
			return { kind: 'returning', session: face.session };
		}
		if (face.kind === 'failed' && face.back === 'chat' && face.session !== undefined) {
			return { kind: 'returning', session: face.session };
		}
		return face;
	}

	if (event.type === 'returned') {
		if (face.kind === 'returning') {
			return { kind: 'terminal' };
		}
		return face;
	}

	return face;
}

/** Returns whether the face is in a transitional state. */
export function isMoving(face: Face): boolean {
	return face.kind === 'ending' || face.kind === 'opening' || face.kind === 'returning';
}
