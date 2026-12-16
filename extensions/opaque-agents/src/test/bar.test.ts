/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barModel, chipIcons } from '../../view/barModel.ts';
import { chipIds } from '../../view/chips.ts';
import type { BarLayout, ChipFacts } from '../../view/chips.ts';

const layout: BarLayout = { left: ['folder', 'branch', 'pullRequest'], right: ['changes', 'account', 'inbox'] };

test('chipIcons has exactly one character for every ChipId', () => {
	for (const id of chipIds) {
		const icon = chipIcons[id];
		assert.equal(typeof icon, 'string');
		assert.equal([...icon].length, 1);
	}
	assert.deepEqual(Object.keys(chipIcons).sort(), [...chipIds].sort());
});

test('barModel splits chips into left and right and omits missing facts', () => {
	const facts: ChipFacts = { folder: 'C:\\repo', branch: 'main' };
	assert.deepEqual(barModel(layout, facts), {
		left: [
			{ id: 'folder', text: 'repo', title: 'Open Folder in Code', pressable: true },
			{ id: 'branch', text: 'main', title: 'Show Changes', pressable: true },
		],
		right: [],
	});
});

test('barModel uses specified titles and pressable chips', () => {
	const facts: ChipFacts = {
		folder: 'C:\\repo',
		branch: 'main',
		pullRequest: { number: 12, state: 'OPEN', draft: false },
		files: 3,
		added: 10,
		removed: 2,
		email: 'a@b.com',
		plan: 'Claude Pro',
		unread: 0,
		machine: 'laptop',
		time: '14:30',
		date: '2026-06-10',
		node: 'v24.1.0',
		python: 'venv',
		model: 'gpt-5',
	};
	const model = barModel({ left: [...chipIds], right: [] }, facts);
	const byId = new Map(model.left.map(chip => [chip.id, chip]));
	assert.deepEqual(byId.get('folder'), { id: 'folder', text: 'repo', title: 'Open Folder in Code', pressable: true });
	assert.deepEqual(byId.get('branch'), { id: 'branch', text: 'main', title: 'Show Changes', pressable: true });
	assert.deepEqual(byId.get('pullRequest'), { id: 'pullRequest', text: '#12 Open', title: 'Show Pull Request', pressable: true });
	assert.deepEqual(byId.get('changes'), { id: 'changes', text: '3 files +10 -2', title: 'Show Changes', pressable: true });
	assert.deepEqual(byId.get('account'), { id: 'account', text: 'a@b.com  Claude Pro', title: 'a@b.com  Claude Pro', pressable: false });
	assert.deepEqual(byId.get('inbox'), { id: 'inbox', text: '0', title: 'Show Inbox', pressable: true });
	assert.deepEqual(byId.get('machine'), { id: 'machine', text: 'laptop', title: 'laptop', pressable: false });
	assert.deepEqual(byId.get('time'), { id: 'time', text: '14:30', title: '14:30', pressable: false });
	assert.deepEqual(byId.get('date'), { id: 'date', text: '2026-06-10', title: '2026-06-10', pressable: false });
	assert.deepEqual(byId.get('node'), { id: 'node', text: 'Node 24.1.0', title: 'Node 24.1.0', pressable: false });
	assert.deepEqual(byId.get('python'), { id: 'python', text: 'Python venv', title: 'Python venv', pressable: false });
	assert.deepEqual(byId.get('model'), { id: 'model', text: 'gpt-5', title: 'gpt-5', pressable: false });
});

test('barModel omits chips with no text and keeps order', () => {
	const model = barModel({ left: ['folder', 'branch', 'changes'], right: ['inbox'] }, { folder: 'C:\\repo', unread: 2 });
	assert.deepEqual(model.left.map(c => c.id), ['folder']);
	assert.deepEqual(model.right.map(c => c.id), ['inbox']);
});
