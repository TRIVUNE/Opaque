/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMoving, nextFace, type Face } from '../../view/face.ts';

test('nextFace transitions through the happy path', () => {
	const ending = nextFace({ kind: 'terminal' }, { type: 'toChat' });
	assert.deepEqual(ending, { kind: 'ending' });

	const opening = nextFace({ kind: 'ending' }, { type: 'ended' });
	assert.deepEqual(opening, { kind: 'opening' });

	const chat = nextFace({ kind: 'opening' }, { type: 'opened', session: 's1' });
	assert.deepEqual(chat, { kind: 'chat', session: 's1' });

	const returning = nextFace({ kind: 'chat', session: 's1' }, { type: 'toTerminal' });
	assert.deepEqual(returning, { kind: 'returning', session: 's1' });

	const terminal = nextFace({ kind: 'returning', session: 's1' }, { type: 'returned' });
	assert.deepEqual(terminal, { kind: 'terminal' });
});

test('nextFace records failures with the right back target', () => {
	assert.deepEqual(nextFace({ kind: 'ending' }, { type: 'fail', words: 'nope' }), { kind: 'failed', words: 'nope', back: 'terminal' });
	assert.deepEqual(nextFace({ kind: 'opening' }, { type: 'fail', words: 'nope' }), { kind: 'failed', words: 'nope', back: 'terminal' });
	assert.deepEqual(nextFace({ kind: 'returning', session: 's1' }, { type: 'fail', words: 'nope' }), { kind: 'failed', words: 'nope', back: 'chat', session: 's1' });
});

test('nextFace dismisses failures to the right place', () => {
	assert.deepEqual(nextFace({ kind: 'failed', words: 'x', back: 'terminal' }, { type: 'dismiss' }), { kind: 'terminal' });
	assert.deepEqual(nextFace({ kind: 'failed', words: 'x', back: 'chat', session: 's1' }, { type: 'dismiss' }), { kind: 'chat', session: 's1' });
});

test('nextFace allows retry and back from failed states', () => {
	assert.deepEqual(nextFace({ kind: 'failed', words: 'x', back: 'terminal' }, { type: 'toChat' }), { kind: 'ending' });
	assert.deepEqual(nextFace({ kind: 'failed', words: 'x', back: 'chat', session: 's1' }, { type: 'toTerminal' }), { kind: 'returning', session: 's1' });
});

test('nextFace returns the same object for invalid transitions', () => {
	const terminal: Face = { kind: 'terminal' };
	assert.equal(nextFace(terminal, { type: 'ended' }), terminal);
	assert.equal(nextFace(terminal, { type: 'opened', session: 's1' }), terminal);
	assert.equal(nextFace(terminal, { type: 'returned' }), terminal);
	assert.equal(nextFace(terminal, { type: 'toTerminal' }), terminal);
	assert.equal(nextFace(terminal, { type: 'dismiss' }), terminal);
	assert.equal(nextFace(terminal, { type: 'fail', words: 'x' }), terminal);

	const chat: Face = { kind: 'chat', session: 's1' };
	assert.equal(nextFace(chat, { type: 'toChat' }), chat);
	assert.equal(nextFace(chat, { type: 'ended' }), chat);
	assert.equal(nextFace(chat, { type: 'opened', session: 's2' }), chat);
	assert.equal(nextFace(chat, { type: 'returned' }), chat);
	assert.equal(nextFace(chat, { type: 'dismiss' }), chat);
	assert.equal(nextFace(chat, { type: 'fail', words: 'x' }), chat);

	const failedTerminal: Face = { kind: 'failed', words: 'x', back: 'terminal' };
	assert.equal(nextFace(failedTerminal, { type: 'toTerminal' }), failedTerminal);
	assert.equal(nextFace(failedTerminal, { type: 'ended' }), failedTerminal);

	const failedChat: Face = { kind: 'failed', words: 'x', back: 'chat', session: 's1' };
	assert.equal(nextFace(failedChat, { type: 'toChat' }), failedChat);
	assert.equal(nextFace(failedChat, { type: 'returned' }), failedChat);
});

test('moving states ignore toChat and toTerminal', () => {
	const ending: Face = { kind: 'ending' };
	assert.equal(nextFace(ending, { type: 'toChat' }), ending);
	assert.equal(nextFace(ending, { type: 'toTerminal' }), ending);

	const opening: Face = { kind: 'opening' };
	assert.equal(nextFace(opening, { type: 'toChat' }), opening);
	assert.equal(nextFace(opening, { type: 'toTerminal' }), opening);

	const returning: Face = { kind: 'returning', session: 's1' };
	assert.equal(nextFace(returning, { type: 'toChat' }), returning);
	assert.equal(nextFace(returning, { type: 'toTerminal' }), returning);
});

test('isMoving is true only for ending, opening, returning', () => {
	assert.equal(isMoving({ kind: 'ending' }), true);
	assert.equal(isMoving({ kind: 'opening' }), true);
	assert.equal(isMoving({ kind: 'returning', session: 's1' }), true);
	assert.equal(isMoving({ kind: 'terminal' }), false);
	assert.equal(isMoving({ kind: 'chat', session: 's1' }), false);
	assert.equal(isMoving({ kind: 'failed', words: 'x', back: 'terminal' }), false);
});
