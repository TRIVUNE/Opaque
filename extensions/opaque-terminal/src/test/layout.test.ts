/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLayouts, planTab, type Pane, type Step } from '../layout.ts';

const valid = JSON.stringify({
	layouts: [{
		name: 'dev',
		tabs: [
			{ split: 'right', panes: [{ name: 'server', cwd: 'app', commands: ['pnpm dev'] }, { split: 'down', panes: [{}, { name: 'git' }] }] },
			{ name: 'logs' },
		],
	}],
});

test('parses a valid file with nested splits', () => {
	assert.deepStrictEqual(parseLayouts(valid), {
		ok: true,
		layouts: [{
			name: 'dev',
			tabs: [
				{
					kind: 'split', direction: 'right', panes: [
						{ kind: 'terminal', name: 'server', cwd: 'app', commands: ['pnpm dev'] },
						{
							kind: 'split', direction: 'down', panes: [
								{ kind: 'terminal', name: undefined, cwd: undefined, commands: [] },
								{ kind: 'terminal', name: 'git', cwd: undefined, commands: [] },
							]
						},
					]
				},
				{ kind: 'terminal', name: 'logs', cwd: undefined, commands: [] },
			],
		}],
	});
});

test('names the bad field for each kind of error', () => {
	const errorOf = (file: unknown) => {
		const result = parseLayouts(JSON.stringify(file));
		return result.ok ? 'ok' : result.error;
	};
	const tab = (pane: unknown) => ({ layouts: [{ name: 'a', tabs: [pane] }] });
	assert.deepStrictEqual([
		parseLayouts('{').ok,
		errorOf([]),
		errorOf({ layouts: 1 }),
		errorOf({ layouts: [{ tabs: [{}] }] }),
		errorOf({ layouts: [{ name: 'a', tabs: [] }] }),
		errorOf(tab({ split: 'left', panes: [{}, {}] })),
		errorOf(tab({ split: 'right', panes: [{}] })),
		errorOf(tab({ split: 'right', panes: [{}, { cwd: 3 }] })),
		errorOf(tab({ cwd: 'C:\\work' })),
		errorOf(tab({ cwd: '/work' })),
		errorOf(tab({ commands: ['ok', ''] })),
		errorOf(tab({ command: 'ls' })),
		errorOf({ layouts: [], extra: true }),
	], [
		false,
		'file: expected an object',
		'layouts: expected a list',
		'layouts[0].name: expected a non-empty string',
		'layouts[0].tabs: needs at least one tab',
		'layouts[0].tabs[0].split: expected "right" or "down"',
		'layouts[0].tabs[0].panes: a split needs at least two panes',
		'layouts[0].tabs[0].panes[1].cwd: expected a non-empty string',
		'layouts[0].tabs[0].cwd: must be relative to the workspace folder',
		'layouts[0].tabs[0].cwd: must be relative to the workspace folder',
		'layouts[0].tabs[0].commands[1]: expected a non-empty string',
		'layouts[0].tabs[0].command: unknown field (allowed: name, cwd, commands)',
		'extra: unknown field (allowed: layouts)',
	]);
});

/**
 * Runs a plan on a model of the editor grid (groups in grid order, a new group lands after the active one)
 * and returns the terminal names in grid order, plus the active place at the end.
 * @param steps The plan.
 */
function simulate(steps: readonly Step[]): { groups: (string | undefined)[]; active: number } {
	const groups: (string | undefined)[] = [undefined];
	let active = 0;
	for (const step of steps) {
		if (step.kind === 'newGroup') {
			groups.splice(++active, 0, undefined);
		} else if (step.kind === 'focus') {
			active += step.delta;
			assert.ok(active >= 0 && active < groups.length, 'focus stays inside the tab');
		} else {
			assert.equal(groups[active], undefined, 'one terminal per group');
			groups[active] = step.pane.name;
		}
	}
	return { groups, active };
}

test('plans nested splits so terminals land in tree order and the first ends active', () => {
	const leaf = (name: string): Pane => ({ kind: 'terminal', name, commands: [] });
	const tab: Pane = {
		kind: 'split', direction: 'right', panes: [
			{ kind: 'split', direction: 'down', panes: [leaf('a'), leaf('b')] },
			leaf('c'),
			{ kind: 'split', direction: 'down', panes: [leaf('d'), { kind: 'split', direction: 'right', panes: [leaf('e'), leaf('f')] }] },
		]
	};
	assert.deepStrictEqual(simulate(planTab(tab)), { groups: ['a', 'b', 'c', 'd', 'e', 'f'], active: 0 });
	assert.deepStrictEqual(planTab(leaf('solo')), [{ kind: 'terminal', pane: leaf('solo') }]);
});
