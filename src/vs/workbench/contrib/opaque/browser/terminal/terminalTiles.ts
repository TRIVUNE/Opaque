/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import './media/terminalTiles.css';
import { Direction as GridDirection, ISerializableView, ISerializedGrid, Orientation, orthogonal, SerializableGrid, Sizing } from '../../../../../base/browser/ui/grid/grid.js';
import { addDisposableListener, EventType } from '../../../../../base/browser/dom.js';
import { Event } from '../../../../../base/common/event.js';
import { Disposable, MutableDisposable, toDisposable } from '../../../../../base/common/lifecycle.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { containsDragType } from '../../../../../platform/dnd/browser/dnd.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { Direction, ITerminalEditorService, ITerminalGroupService, ITerminalInstance, ITerminalService, TerminalDataTransfers } from '../../../terminal/browser/terminal.js';
import { getTerminalResourcesFromDragEvent } from '../../../terminal/browser/terminalUri.js';
import { ITerminalTilesService, leafNonce, shapeNonces } from './terminalTilesService.js';

const minimumTileWidth = 80;
const minimumTileHeight = 60;

/** The drop sides of a pane, each with the class that makes VS Code's drop overlay cover that half. */
const dropSides = [
	{ direction: GridDirection.Left, className: 'opaque-drop-left' },
	{ direction: GridDirection.Right, className: 'opaque-drop-right' },
	{ direction: GridDirection.Up, className: 'opaque-drop-up' },
	{ direction: GridDirection.Down, className: 'opaque-drop-down' },
];

function toGridDirection(direction: Direction): GridDirection {
	switch (direction) {
		case Direction.Left: return GridDirection.Left;
		case Direction.Right: return GridDirection.Right;
		case Direction.Up: return GridDirection.Up;
		case Direction.Down: return GridDirection.Down;
	}
}

function oppositeOf(direction: GridDirection): GridDirection {
	switch (direction) {
		case GridDirection.Left: return GridDirection.Right;
		case GridDirection.Right: return GridDirection.Left;
		case GridDirection.Up: return GridDirection.Down;
		case GridDirection.Down: return GridDirection.Up;
	}
}

function isHorizontalAxis(direction: GridDirection): boolean {
	return direction === GridDirection.Left || direction === GridDirection.Right;
}

/**
 * Lets a terminal be dropped on any side of a pane. VS Code's own drop controller knows only before and after, so this
 * listens first (capture phase). For drops it can serve it moves the terminal and ends the drag for VS Code's controller;
 * all other drags go on to VS Code untouched.
 */
class TileDropTarget extends Disposable {
	private _className: string | undefined;

	constructor(
		private readonly _element: HTMLElement,
		private readonly _instance: ITerminalInstance,
		@ITerminalTilesService private readonly _tilesService: ITerminalTilesService,
		@ITerminalGroupService private readonly _groupService: ITerminalGroupService,
		@ITerminalEditorService private readonly _editorService: ITerminalEditorService,
		@ITerminalService private readonly _terminalService: ITerminalService,
	) {
		super();
		this._register(addDisposableListener(this._element, EventType.DRAG_OVER, e => this._onDragOver(e), true));
		this._register(addDisposableListener(this._element, EventType.DRAG_LEAVE, e => this._onDragLeave(e), true));
		this._register(addDisposableListener(this._element, EventType.DROP, e => this._onDrop(e), true));
		this._register(addDisposableListener(this._element, EventType.DRAG_END, () => this._clearSide(), true));
		this._register(toDisposable(() => this._clearSide()));
	}

	private _onDragOver(e: DragEvent): void {
		if (containsDragType(e, TerminalDataTransfers.Terminals)) {
			this._showSide(this._nearestSide(e));
		}
	}

	private _onDragLeave(e: DragEvent): void {
		// Moving over a child fires a leave too: only leaving the pane itself counts.
		const box = this._element.getBoundingClientRect();
		const isOutside = e.clientX < box.left || e.clientX >= box.right || e.clientY < box.top || e.clientY >= box.bottom;
		if (isOutside) {
			this._clearSide();
		}
	}

	private _onDrop(e: DragEvent): void {
		const direction = this._nearestSide(e);
		this._clearSide();
		if (!containsDragType(e, TerminalDataTransfers.Terminals)) {
			return;
		}
		const resources = getTerminalResourcesFromDragEvent(e);
		if (!resources) {
			return;
		}

		const panelSources: ITerminalInstance[] = [];
		const editorSources: ITerminalInstance[] = [];
		for (const resource of resources) {
			const panelSource = this._groupService.getInstanceFromResource(resource);
			const editorSource = panelSource ? undefined : this._editorService.getInstanceFromResource(resource);
			if (panelSource) {
				panelSources.push(panelSource);
			} else if (editorSource) {
				editorSources.push(editorSource);
			} else {
				// A terminal from another window: VS Code's controller handles that.
				return;
			}
		}

		e.preventDefault();
		e.stopPropagation();
		// VS Code's controller never sees this drop, so it would keep its overlay. A drag end makes it remove it.
		this._element.dispatchEvent(new DragEvent(EventType.DRAG_END));

		for (const source of editorSources) {
			void this._move(source, direction, true);
		}
		for (const source of panelSources) {
			void this._move(source, direction, false);
		}
	}

	private async _move(source: ITerminalInstance, direction: GridDirection, isInEditor: boolean): Promise<void> {
		if (source === this._instance) {
			return;
		}
		if (isInEditor) {
			await this._terminalService.moveToTerminalView(source);
		}
		const side = direction === GridDirection.Left || direction === GridDirection.Up ? 'before' : 'after';
		const placement = this._tilesService.placeNext({ beside: this._instance, direction });
		try {
			this._groupService.moveInstance(source, this._instance, side);
		} finally {
			placement.dispose();
		}
	}

	/** The side of the pane the pointer is nearest to, relative to the width or height of the pane. */
	private _nearestSide(e: DragEvent): GridDirection {
		const box = this._element.getBoundingClientRect();
		const width = box.width || 1;
		const height = box.height || 1;
		const distances = [
			{ direction: GridDirection.Left, distance: (e.clientX - box.left) / width },
			{ direction: GridDirection.Right, distance: (box.right - e.clientX) / width },
			{ direction: GridDirection.Up, distance: (e.clientY - box.top) / height },
			{ direction: GridDirection.Down, distance: (box.bottom - e.clientY) / height },
		];
		return distances.reduce((nearest, next) => next.distance < nearest.distance ? next : nearest).direction;
	}

	private _showSide(direction: GridDirection): void {
		const className = dropSides.find(side => side.direction === direction)?.className;
		if (className === this._className) {
			return;
		}
		this._clearSide();
		if (className) {
			this._element.classList.add(className);
			this._className = className;
		}
	}

	private _clearSide(): void {
		if (this._className) {
			this._element.classList.remove(this._className);
			this._className = undefined;
		}
	}
}

/** One terminal in the grid. The saved shape holds the nonce of its terminal. */
class TerminalTile extends Disposable implements ISerializableView {
	readonly element = document.createElement('div');
	readonly minimumWidth = minimumTileWidth;
	readonly maximumWidth = Number.POSITIVE_INFINITY;
	readonly minimumHeight = minimumTileHeight;
	readonly maximumHeight = Number.POSITIVE_INFINITY;
	readonly onDidChange = Event.None;

	constructor(
		readonly instance: ITerminalInstance,
		private readonly _onDidLayout: () => void,
		instantiationService: IInstantiationService,
	) {
		super();
		// VS Code's stylesheet uses this class.
		this.element.className = 'terminal-split-pane';
		this.instance.attachToElement(this.element);
		this._register(instantiationService.createInstance(TileDropTarget, this.element, this.instance));
	}

	layout(width: number, height: number): void {
		// Only layout when both sizes are known.
		if (width > 0 && height > 0) {
			this.instance.layout({ width, height });
			this._onDidLayout();
		}
	}

	toJSON(): object {
		return { nonce: this.instance.shellIntegrationNonce };
	}
}

/** Stands in for a terminal that has not come back yet while a saved shape is rebuilt. */
class PlaceholderTile implements ISerializableView {
	readonly element = document.createElement('div');
	readonly minimumWidth = minimumTileWidth;
	readonly maximumWidth = Number.POSITIVE_INFINITY;
	readonly minimumHeight = minimumTileHeight;
	readonly maximumHeight = Number.POSITIVE_INFINITY;
	readonly onDidChange = Event.None;

	constructor(private readonly _nonce: string) { }

	layout(): void { }

	toJSON(): object {
		return { nonce: this._nonce };
	}
}

/**
 * The panes of one terminal group on VS Code's grid, so a pane can be split right and down. It stands in for
 * `SplitPaneContainer` in `TerminalGroup` and offers the same members.
 */
export class TerminalTiles extends Disposable {
	private readonly _gridHolder = this._register(new MutableDisposable<SerializableGrid<ISerializableView>>());
	/** The tiles in the order of the terminals in the group. */
	private _tiles: TerminalTile[] = [];
	private _width = 0;
	private _height = 0;
	private _hasLaidOut = false;
	/** The saved shape the group is being restored from, until all its terminals are back. */
	private _restoringShape: ISerializedGrid | undefined;
	/** The shape from before the zoom, as the zoomed sizes must not be saved. */
	private _shapeBeforeZoom: ISerializedGrid | undefined;

	constructor(
		private readonly _container: HTMLElement,
		public orientation: Orientation,
		@IInstantiationService private readonly _instantiationService: IInstantiationService,
		@ITerminalTilesService private readonly _tilesService: ITerminalTilesService,
		@ILogService private readonly _logService: ILogService,
	) {
		super();
		this._register(this._tilesService.register(this));
		this._register(toDisposable(() => this._tiles.forEach(tile => tile.dispose())));
	}

	private get _grid(): SerializableGrid<ISerializableView> | undefined {
		return this._gridHolder.value;
	}

	get isZoomed(): boolean {
		return this._grid?.hasMaximizedView() ?? false;
	}

	has(instance: ITerminalInstance): boolean {
		return this._tileOf(instance) !== undefined;
	}

	/** Whether a zoom keeps this terminal out of sight. */
	isHiddenByZoom(instance: ITerminalInstance): boolean {
		const tile = this._tileOf(instance);
		return !!tile && !!this._grid && this.isZoomed && !this._grid.isViewMaximized(tile);
	}

	split(instance: ITerminalInstance, index: number): void {
		const tile = new TerminalTile(instance, () => this._tilesService.shapeChanged(), this._instantiationService);
		const position = Number.isInteger(index) ? Math.min(Math.max(index, 0), this._tiles.length) : this._tiles.length;
		this._tiles.splice(position, 0, tile);
		// Taken for every terminal, so each saved terminal is given out once.
		const savedShape = this._tilesService.takeSavedShape(instance.shellIntegrationNonce);
		this._withDisabledLayout(() => this._addTile(tile, position, savedShape));
		this._tilesService.shapeChanged();
	}

	remove(instance: ITerminalInstance): void {
		const index = this._tiles.findIndex(tile => tile.instance === instance);
		if (index === -1) {
			return;
		}
		const [tile] = this._tiles.splice(index, 1);
		this._restoringShape = undefined;
		this._withDisabledLayout(() => {
			if (this._tiles.length === 0) {
				// A grid is never empty: it goes with its last tile and the next tile makes a new one.
				this._grid?.element.remove();
				this._gridHolder.clear();
			} else {
				this._grid?.removeView(tile, Sizing.Distribute);
			}
		});
		instance.detachFromElement();
		tile.dispose();
		this._tilesService.shapeChanged();
	}

	layout(width: number, height: number): void {
		this._width = width;
		this._height = height;
		this._layoutGrid();
	}

	setOrientation(orientation: Orientation): void {
		if (this.orientation === orientation) {
			return;
		}
		this.orientation = orientation;
		if (this._grid) {
			this._grid.orientation = orthogonal(this._grid.orientation);
			this._layoutGrid();
		}
		this._tilesService.shapeChanged();
	}

	resizePane(index: number, direction: Direction, amount: number): void {
		const tile = this._tiles[index];
		if (tile) {
			this.resize(tile.instance, direction, amount);
		}
	}

	/** Does nothing: the saved shape of Opaque holds the sizes, not the relative sizes of VS Code. */
	resizePanes(_relativeSizes: number[]): void { }

	getPaneSize(instance: ITerminalInstance): number {
		const tile = this._tileOf(instance);
		if (!tile || !this._grid || !this._hasLaidOut) {
			return 0;
		}
		const size = this._grid.getViewSize(tile);
		return this.orientation === Orientation.HORIZONTAL ? size.width : size.height;
	}

	/** The terminal next to this one in a direction. */
	neighbour(instance: ITerminalInstance, direction: Direction): ITerminalInstance | undefined {
		const tile = this._tileOf(instance);
		if (!tile || !this._grid || !this._hasLaidOut || this.isZoomed) {
			return undefined;
		}
		const neighbourViews = this._grid.getNeighborViews(tile, toGridDirection(direction));
		return this._tiles.find(candidate => neighbourViews.includes(candidate))?.instance;
	}

	/**
	 * Moves a border of the pane. The pane grows in the direction when it has a neighbour there. Otherwise its other
	 * border moves that way, as the last pane of VS Code's split view works against its left neighbour.
	 * @returns false when the pane has no neighbour on that axis.
	 */
	resize(instance: ITerminalInstance, direction: Direction, amount: number): boolean {
		const tile = this._tileOf(instance);
		if (!tile || !this._grid || !this._hasLaidOut || this.isZoomed) {
			return false;
		}
		const gridDirection = toGridDirection(direction);
		let growth = amount;
		if (!this._hasNeighbour(tile, gridDirection)) {
			if (!this._hasNeighbour(tile, oppositeOf(gridDirection))) {
				return false;
			}
			growth = -amount;
		}
		const size = this._grid.getViewSize(tile);
		if (isHorizontalAxis(gridDirection)) {
			this._grid.resizeView(tile, { width: Math.max(tile.minimumWidth, size.width + growth) });
		} else {
			this._grid.resizeView(tile, { height: Math.max(tile.minimumHeight, size.height + growth) });
		}
		return true;
	}

	/** Shows only this pane, or goes back to all panes when one is zoomed. */
	toggleZoom(instance: ITerminalInstance): void {
		const tile = this._tileOf(instance);
		if (!tile || !this._grid || !this._hasLaidOut || this._tiles.length < 2) {
			return;
		}
		if (this.isZoomed) {
			this.exitZoom();
			return;
		}
		this._shapeBeforeZoom = this.serialize();
		this._grid.maximizeView(tile);
	}

	exitZoom(): void {
		if (this.isZoomed) {
			this._grid?.exitMaximizedView();
		}
		this._shapeBeforeZoom = undefined;
	}

	/** The shape to save, or undefined when there is nothing to save. */
	serialize(): ISerializedGrid | undefined {
		if (this._restoringShape && !this._isRestoreComplete(this._restoringShape)) {
			// Terminals are still coming back: keep what was saved.
			return this._restoringShape;
		}
		if (!this._grid || !this._hasLaidOut || this._tiles.length < 2) {
			return undefined;
		}
		return this.isZoomed ? this._shapeBeforeZoom : this._grid.serialize();
	}

	private _tileOf(instance: ITerminalInstance): TerminalTile | undefined {
		return this._tiles.find(tile => tile.instance === instance);
	}

	private _hasNeighbour(tile: TerminalTile, direction: GridDirection): boolean {
		return (this._grid?.getNeighborViews(tile, direction).length ?? 0) > 0;
	}

	private _isRestoreComplete(shape: ISerializedGrid): boolean {
		const presentNonces = this._tiles.map(tile => tile.instance.shellIntegrationNonce);
		return shapeNonces(shape.root).every(nonce => presentNonces.includes(nonce));
	}

	private _layoutGrid(): void {
		if (this._grid && this._width > 0 && this._height > 0) {
			this._grid.layout(this._width, this._height);
			this._hasLaidOut = true;
		}
	}

	/** Terminals that are changed at once must not send wrong sizes to their shells, so their layout waits. */
	private _withDisabledLayout(change: () => void): void {
		try {
			this._tiles.forEach(tile => tile.instance.disableLayout = true);
			change();
		} finally {
			this._tiles.forEach(tile => tile.instance.disableLayout = false);
		}
		this._layoutGrid();
	}

	private _installGrid(grid: SerializableGrid<ISerializableView>): void {
		this._grid?.element.remove();
		this._gridHolder.value = grid;
		this._hasLaidOut = false;
		this._container.appendChild(grid.element);
	}

	/** Puts a tile in the grid: beside a placed pane, in its saved shape, or next to its neighbour in the list. */
	private _addTile(tile: TerminalTile, position: number, savedShape: ISerializedGrid | undefined): void {
		const grid = this._grid;
		if (!grid) {
			this._installGrid(new SerializableGrid(tile));
			this._restoringShape = savedShape;
			return;
		}

		const placement = this._tilesService.placement;
		const placedBeside = placement && placement.beside !== tile.instance ? this._tileOf(placement.beside) : undefined;
		if (placement && placedBeside) {
			grid.addView(tile, Sizing.Distribute, placedBeside, placement.direction);
			return;
		}

		if (savedShape && savedShape === this._restoringShape && this._rebuildFrom(savedShape)) {
			return;
		}

		const isFirst = position === 0;
		const reference = isFirst ? this._tiles[1] : this._tiles[position - 1];
		const isRow = this.orientation === Orientation.HORIZONTAL;
		const direction = isRow
			? (isFirst ? GridDirection.Left : GridDirection.Right)
			: (isFirst ? GridDirection.Up : GridDirection.Down);
		grid.addView(tile, Sizing.Distribute, reference, direction);
	}

	/**
	 * Builds the saved shape with the terminals that are here. A stand-in holds the place of each missing terminal
	 * until the grid closes the gap itself.
	 * @returns false when the shape cannot be built; the grid is not changed then.
	 */
	private _rebuildFrom(shape: ISerializedGrid): boolean {
		if (!this._isPresentSubsetOf(shape)) {
			return false;
		}
		const tileByNonce = new Map(this._tiles.map(tile => [tile.instance.shellIntegrationNonce, tile]));
		const placeholders: PlaceholderTile[] = [];
		let grid: SerializableGrid<ISerializableView>;
		try {
			grid = SerializableGrid.deserialize<ISerializableView>(shape, {
				fromJSON: data => {
					const nonce = leafNonce(data);
					const tile = tileByNonce.get(nonce);
					if (tile) {
						return tile;
					}
					const placeholder = new PlaceholderTile(nonce);
					placeholders.push(placeholder);
					return placeholder;
				}
			});
		} catch (error) {
			this._logService.warn('Opaque: the saved shape of the terminals cannot be restored', error);
			return false;
		}

		this._installGrid(grid);
		this._layoutGrid();
		for (const placeholder of placeholders) {
			grid.removeView(placeholder, Sizing.Distribute);
		}
		return true;
	}

	/** Checks the shape before it is built, as building moves the elements of the tiles. */
	private _isPresentSubsetOf(shape: ISerializedGrid): boolean {
		try {
			const nonces = shapeNonces(shape.root);
			return this._tiles.every(tile => nonces.includes(tile.instance.shellIntegrationNonce));
		} catch (error) {
			this._logService.warn('Opaque: the saved shape of the terminals is not valid', error);
			return false;
		}
	}
}
