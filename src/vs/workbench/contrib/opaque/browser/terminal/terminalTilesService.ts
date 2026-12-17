/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Direction as GridDirection, ISerializedGrid, ISerializedNode } from '../../../../../base/browser/ui/grid/grid.js';
import { RunOnceScheduler } from '../../../../../base/common/async.js';
import { Disposable, IDisposable, toDisposable } from '../../../../../base/common/lifecycle.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { createDecorator } from '../../../../../platform/instantiation/common/instantiation.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { ILifecycleService } from '../../../../services/lifecycle/common/lifecycle.js';
import { ITerminalInstance } from '../../../terminal/browser/terminal.js';
import type { TerminalTiles } from './terminalTiles.js';

const storageKey = 'opaque.terminalTiles';
const saveDelayMs = 500;
/**
 * Terminals come back one after another after a restart. Until this time has passed, shapes whose terminals have not
 * come back yet stay in storage, so a save in between does not lose them.
 */
const restoreGraceMs = 30_000;

/** Where a pane goes: on one side of another pane. */
export interface TilePlacement {
	readonly beside: ITerminalInstance;
	readonly direction: GridDirection;
}

export interface ITerminalTilesService {
	readonly _serviceBrand: undefined;
	/** The placement for the panes added until the returned disposable is disposed. */
	readonly placement: TilePlacement | undefined;
	placeNext(placement: TilePlacement): IDisposable;
	/** Registers the tiles of one terminal group. */
	register(tiles: TerminalTiles): IDisposable;
	/** The tiles that show a terminal. */
	tilesOf(instance: ITerminalInstance): TerminalTiles | undefined;
	/** The saved shape that holds the terminal with this nonce. Each nonce is given out once. */
	takeSavedShape(nonce: string): ISerializedGrid | undefined;
	/** Called by tiles whenever their shape or sizes change. Saves all shapes a moment later. */
	shapeChanged(): void;
}

export const ITerminalTilesService = createDecorator<ITerminalTilesService>('opaqueTerminalTilesService');

/** The nonce a leaf of a saved shape holds. Throws when the leaf is not one of ours. */
export function leafNonce(data: unknown): string {
	// Saved leaves are written by TerminalTile.toJSON as { nonce }; anything else is not ours.
	const leaf = data as { readonly nonce?: unknown } | null | undefined;
	if (typeof leaf?.nonce === 'string') {
		return leaf.nonce;
	}
	throw new Error('A leaf of the terminal tiles has no nonce');
}

/** The nonces of the terminals in a shape. Throws when the shape is not one of ours. */
export function shapeNonces(node: ISerializedNode): string[] {
	if (node.type === 'branch') {
		return node.data.flatMap(shapeNonces);
	}
	return [leafNonce(node.data)];
}

export class TerminalTilesService extends Disposable implements ITerminalTilesService {
	declare readonly _serviceBrand: undefined;

	private _placement: TilePlacement | undefined;
	private readonly _groups = new Set<TerminalTiles>();
	private readonly _saver = this._register(new RunOnceScheduler(() => this._save(), saveDelayMs));
	/** Nonce to saved shape. Undefined until the first read of storage. */
	private _shapeByNonce: Map<string, ISerializedGrid> | undefined;
	/** Saved shapes of which no terminal has come back yet. */
	private readonly _untouchedShapes = new Set<ISerializedGrid>();
	private _loadedAt = 0;

	constructor(
		@IStorageService private readonly _storageService: IStorageService,
		@ILifecycleService private readonly _lifecycleService: ILifecycleService,
	) {
		super();
		// A change in the last moment before closing is saved now, as saving stops once the window closes.
		this._register(this._lifecycleService.onBeforeShutdown(() => this._saver.flush()));
	}

	get placement(): TilePlacement | undefined {
		return this._placement;
	}

	placeNext(placement: TilePlacement): IDisposable {
		this._placement = placement;
		return toDisposable(() => {
			if (this._placement === placement) {
				this._placement = undefined;
			}
		});
	}

	register(tiles: TerminalTiles): IDisposable {
		this._groups.add(tiles);
		return toDisposable(() => this._groups.delete(tiles));
	}

	tilesOf(instance: ITerminalInstance): TerminalTiles | undefined {
		for (const tiles of this._groups) {
			if (tiles.has(instance)) {
				return tiles;
			}
		}
		return undefined;
	}

	takeSavedShape(nonce: string): ISerializedGrid | undefined {
		const shapeByNonce = this._load();
		const shape = shapeByNonce.get(nonce);
		shapeByNonce.delete(nonce);
		if (shape) {
			this._untouchedShapes.delete(shape);
		}
		return shape;
	}

	shapeChanged(): void {
		// While the window closes VS Code disposes every terminal. That must not shrink the saved shapes.
		if (!this._lifecycleService.willShutdown) {
			this._saver.schedule();
		}
	}

	private _load(): Map<string, ISerializedGrid> {
		if (this._shapeByNonce) {
			return this._shapeByNonce;
		}
		this._shapeByNonce = new Map();
		this._loadedAt = Date.now();
		for (const shape of this._readStoredShapes()) {
			try {
				// All nonces are read first, so a bad shape adds none.
				const nonces = shapeNonces(shape.root);
				for (const nonce of nonces) {
					this._shapeByNonce.set(nonce, shape);
				}
				this._untouchedShapes.add(shape);
			} catch {
				// A shape we cannot read is ignored.
			}
		}
		return this._shapeByNonce;
	}

	private _readStoredShapes(): ISerializedGrid[] {
		const text = this._storageService.get(storageKey, StorageScope.WORKSPACE);
		if (!text) {
			return [];
		}
		try {
			const parsed: unknown = JSON.parse(text);
			return Array.isArray(parsed) ? parsed : [];
		} catch {
			return [];
		}
	}

	private _save(): void {
		if (this._lifecycleService.willShutdown) {
			return;
		}
		const shapes: ISerializedGrid[] = [];
		for (const tiles of this._groups) {
			const shape = tiles.serialize();
			if (shape) {
				shapes.push(shape);
			}
		}
		if (this._shapeByNonce && Date.now() - this._loadedAt < restoreGraceMs) {
			shapes.push(...this._untouchedShapes);
		}
		if (shapes.length === 0) {
			this._storageService.remove(storageKey, StorageScope.WORKSPACE);
			return;
		}
		this._storageService.store(storageKey, JSON.stringify(shapes), StorageScope.WORKSPACE, StorageTarget.MACHINE);
	}
}

registerSingleton(ITerminalTilesService, TerminalTilesService, InstantiationType.Delayed);
