/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'assert';
import { Direction, ISerializedNode, Orientation } from '../../../../../../base/browser/ui/grid/grid.js';
import { timeout } from '../../../../../../base/common/async.js';
import { DisposableStore } from '../../../../../../base/common/lifecycle.js';
import { upcastPartial } from '../../../../../../base/test/common/mock.js';
import { ensureNoDisposablesAreLeakedInTestSuite } from '../../../../../../base/test/common/utils.js';
import { TestInstantiationService } from '../../../../../../platform/instantiation/test/common/instantiationServiceMock.js';
import { ILogService, NullLogService } from '../../../../../../platform/log/common/log.js';
import { IStorageService, StorageScope } from '../../../../../../platform/storage/common/storage.js';
import { ILifecycleService, ShutdownReason } from '../../../../../services/lifecycle/common/lifecycle.js';
import { TestLifecycleService, TestStorageService } from '../../../../../test/common/workbenchTestServices.js';
import { Direction as TerminalDirection, ITerminalEditorService, ITerminalGroupService, ITerminalInstance, ITerminalService } from '../../../../terminal/browser/terminal.js';
import { TerminalTiles } from '../../../browser/terminal/terminalTiles.js';
import { ITerminalTilesService, leafNonce, TerminalTilesService } from '../../../browser/terminal/terminalTilesService.js';

type Names = string | Names[];

suite('Opaque - TerminalTiles', () => {
	const store = ensureNoDisposablesAreLeakedInTestSuite();

	let storage: TestStorageService;
	let lifecycle: TestLifecycleService;

	setup(() => {
		storage = store.add(new TestStorageService());
		lifecycle = store.add(new TestLifecycleService());
	});

	/** One window: a tiles service on the shared storage, and the groups built on it. */
	function createWindow(): { service: TerminalTilesService; createTiles: () => TerminalTiles } {
		const disposables = store.add(new DisposableStore());
		const instantiationService = disposables.add(new TestInstantiationService());
		instantiationService.stub(IStorageService, storage);
		instantiationService.stub(ILifecycleService, lifecycle);
		instantiationService.stub(ILogService, new NullLogService());
		instantiationService.stub(ITerminalGroupService, upcastPartial<ITerminalGroupService>({}));
		instantiationService.stub(ITerminalEditorService, upcastPartial<ITerminalEditorService>({}));
		instantiationService.stub(ITerminalService, upcastPartial<ITerminalService>({}));
		const service = disposables.add(instantiationService.createInstance(TerminalTilesService));
		instantiationService.stub(ITerminalTilesService, service);
		return {
			service,
			createTiles: () => {
				const tiles = disposables.add(instantiationService.createInstance(TerminalTiles, document.createElement('div'), Orientation.HORIZONTAL));
				tiles.layout(1000, 600);
				return tiles;
			}
		};
	}

	let nextInstanceId = 1;
	function createInstance(name: string): ITerminalInstance {
		return upcastPartial<ITerminalInstance>({
			instanceId: nextInstanceId++,
			shellIntegrationNonce: name,
			disableLayout: false,
			attachToElement: () => { },
			detachFromElement: () => { },
			layout: () => { },
		});
	}

	function namesOf(node: ISerializedNode): Names {
		return node.type === 'branch' ? node.data.map(namesOf) : leafNonce(node.data);
	}

	function shapeOf(tiles: TerminalTiles): Names | undefined {
		const shape = tiles.serialize();
		return shape && namesOf(shape.root);
	}

	/** Lets the service save what changed. */
	function waitForSave(): Promise<void> {
		return timeout(700);
	}

	/** A, B right of A, C below B, D below A. */
	function buildFourPanes(service: TerminalTilesService, tiles: TerminalTiles): ITerminalInstance[] {
		const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(createInstance);
		tiles.split(a, 0);
		tiles.split(b, 1);
		const placeC = service.placeNext({ beside: b, direction: Direction.Down });
		tiles.split(c, 2);
		placeC.dispose();
		const placeD = service.placeNext({ beside: a, direction: Direction.Down });
		tiles.split(d, 3);
		placeD.dispose();
		return [a, b, c, d];
	}

	test('four panes come back in the same shape after a restart', async () => {
		const first = createWindow();
		const firstTiles = first.createTiles();
		buildFourPanes(first.service, firstTiles);
		const before = shapeOf(firstTiles);
		await waitForSave();

		const second = createWindow();
		const secondTiles = second.createTiles();
		['A', 'B', 'C', 'D'].forEach((name, index) => secondTiles.split(createInstance(name), index));

		assert.deepStrictEqual({ before, after: shapeOf(secondTiles) }, {
			before: [['A', 'D'], ['B', 'C']],
			after: [['A', 'D'], ['B', 'C']],
		});
	});

	test('a missing pane leaves the others in place and does not throw', async () => {
		const first = createWindow();
		buildFourPanes(first.service, first.createTiles());
		await waitForSave();

		const second = createWindow();
		const tiles = second.createTiles();
		const [a, b, d] = ['A', 'B', 'D'].map(createInstance);
		tiles.split(a, 0);
		tiles.split(b, 1);
		tiles.split(d, 2);

		assert.deepStrictEqual({
			rightOfA: tiles.neighbour(a, TerminalDirection.Right),
			belowA: tiles.neighbour(a, TerminalDirection.Down),
			rightOfD: tiles.neighbour(d, TerminalDirection.Right),
		}, { rightOfA: b, belowA: d, rightOfD: b });
	});

	test('a placement puts a pane below another, a split without one goes right', () => {
		const { service, createTiles } = createWindow();
		const tiles = createTiles();
		const [a, b, c] = ['A', 'B', 'C'].map(createInstance);
		tiles.split(a, 0);
		const placement = service.placeNext({ beside: a, direction: Direction.Down });
		tiles.split(b, 1);
		placement.dispose();
		tiles.split(c, 2);

		assert.deepStrictEqual(shapeOf(tiles), ['A', ['B', 'C']]);
	});

	test('the grid starts again after the last pane goes, and a pane moves with a placement', () => {
		const { service, createTiles } = createWindow();
		const tiles = createTiles();
		const [a, b, c] = ['A', 'B', 'C'].map(createInstance);
		tiles.split(a, 0);
		tiles.split(b, 1);
		tiles.remove(a);
		tiles.remove(b);
		tiles.split(c, 0);
		tiles.split(a, 1);
		tiles.split(b, 2);

		// Move A below B: remove, then split with a placement.
		tiles.remove(a);
		const placement = service.placeNext({ beside: b, direction: Direction.Down });
		tiles.split(a, 2);
		placement.dispose();

		assert.deepStrictEqual(shapeOf(tiles), ['C', ['B', 'A']]);
	});

	test('zoom does not change what is saved, and nothing is saved while the window closes', async () => {
		const { service, createTiles } = createWindow();
		const tiles = createTiles();
		const panes = buildFourPanes(service, tiles);
		const before = shapeOf(tiles);
		tiles.toggleZoom(panes[2]);
		const zoomed = { isZoomed: tiles.isZoomed, shape: shapeOf(tiles) };
		tiles.exitZoom();
		await waitForSave();
		const savedBefore = storage.get('opaque.terminalTiles', StorageScope.WORKSPACE);

		lifecycle.willShutdown = true;
		tiles.remove(panes[0]);
		await waitForSave();

		assert.deepStrictEqual({ before, zoomed, savedKept: storage.get('opaque.terminalTiles', StorageScope.WORKSPACE) === savedBefore }, {
			before: [['A', 'D'], ['B', 'C']],
			zoomed: { isZoomed: true, shape: [['A', 'D'], ['B', 'C']] },
			savedKept: true,
		});
	});

	test('a change just before the window closes is saved', () => {
		const { service, createTiles } = createWindow();
		buildFourPanes(service, createTiles());

		lifecycle.fireBeforeShutdown({ reason: ShutdownReason.CLOSE, veto: () => { }, finalVeto: () => { } });

		assert.strictEqual(typeof storage.get('opaque.terminalTiles', StorageScope.WORKSPACE), 'string');
	});
});
