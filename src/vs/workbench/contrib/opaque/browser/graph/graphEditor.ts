/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import './media/graphEditor.css';
import type { Node as TreeNode } from '@vscode/tree-sitter-wasm';
import { $, addDisposableListener, append, Dimension, EventType, getWindow, isSVGElement, reset, scheduleAtNextAnimationFrame, size } from '../../../../../base/browser/dom.js';
import { IAction, Separator, SubmenuAction, toAction } from '../../../../../base/common/actions.js';
import Severity from '../../../../../base/common/severity.js';
import { RunOnceScheduler } from '../../../../../base/common/async.js';
import { CancellationToken, CancellationTokenSource } from '../../../../../base/common/cancellation.js';
import { Codicon } from '../../../../../base/common/codicons.js';
import { isCancellationError } from '../../../../../base/common/errors.js';
import { DisposableMap, DisposableStore, MutableDisposable, toDisposable } from '../../../../../base/common/lifecycle.js';
import { ResourceMap } from '../../../../../base/common/map.js';
import { clamp } from '../../../../../base/common/numbers.js';
import { basename, dirname, extUri, isEqual, joinPath } from '../../../../../base/common/resources.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { URI } from '../../../../../base/common/uri.js';
import { ICodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { CodeEditorWidget } from '../../../../../editor/browser/widget/codeEditor/codeEditorWidget.js';
import { EditOperation } from '../../../../../editor/common/core/editOperation.js';
import { EditorOption } from '../../../../../editor/common/config/editorOptions.js';
import { IRange, Range } from '../../../../../editor/common/core/range.js';
import { Position } from '../../../../../editor/common/core/position.js';
import { CompletionItemKind, CompletionTriggerKind } from '../../../../../editor/common/languages.js';
import { CompletionOptions, provideSuggestionItems } from '../../../../../editor/contrib/suggest/browser/suggest.js';
import { ILanguageConfigurationService } from '../../../../../editor/common/languages/languageConfigurationRegistry.js';
import { ITextModel, TrackedRangeStickiness } from '../../../../../editor/common/model.js';
import { KeyCode } from '../../../../../base/common/keyCodes.js';
import { ILanguageFeaturesService } from '../../../../../editor/common/services/languageFeatures.js';
import { IResolvedTextEditorModel, ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { getDefinitionsAtPosition } from '../../../../../editor/contrib/gotoSymbol/browser/goToSymbol.js';
import { localize } from '../../../../../nls.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { IContextMenuService } from '../../../../../platform/contextview/browser/contextView.js';
import { IEditorOptions, ITextEditorOptions, ITextEditorSelection } from '../../../../../platform/editor/common/editor.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IHoverService } from '../../../../../platform/hover/browser/hover.js';
import { HoverPosition } from '../../../../../base/browser/ui/hover/hoverWidget.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IQuickInputService, IQuickPickItem } from '../../../../../platform/quickinput/common/quickInput.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { IWorkspaceContextService } from '../../../../../platform/workspace/common/workspace.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { DEFAULT_EDITOR_ASSOCIATION, IEditorOpenContext } from '../../../../common/editor.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { IEditorService, SIDE_GROUP } from '../../../../services/editor/common/editorService.js';
import { getSimpleEditorOptions } from '../../../codeEditor/browser/simpleEditorOptions.js';
import { assignmentForm, assignmentText, freeValueName } from '../../common/graph/assignments.js';
import { addArgument, canHavePortLine, defaultAnchor, deleteBox, insertLine, nameValue, notAboveSource, notBelowTarget, portLineAbove, removeArgument, removeLine, renameInlet, setPortLine, statementOfBox, TextEdit } from '../../common/graph/edit.js';
import { callableNames, callLine, callStyle } from '../../common/graph/callables.js';
import { fileGraph } from '../../common/graph/fileGraph.js';
import { Box, Graph } from '../../common/graph/graph.js';
import { LanguageTable, ModulePaths } from '../../common/graph/languages.js';
import { layoutGraph, Layout, Place } from '../../common/graph/layout.js';
import { branchTitle, folderSteps, GraphLevel, openedSteps, OpenedStep, OpenStep, parseOpenSteps, stepKeyName, upStep } from '../../common/graph/levels.js';
import { CORD_COLOURS, CordColour, cordKey, parseCordColours, withCordColour } from '../../common/graph/cordColours.js';
import { boxKey, placeBoxes, Positions } from '../../common/graph/positions.js';
import { readPlan } from '../../common/graph/plan.js';
import { formatPortLine, IDENTIFIER, parsePortInput, PortLine } from '../../common/graph/ports.js';
import { collectIdentifiers } from '../../common/graph/reader/tree.js';
import { renderTree, type CordStyle, type SvgNode } from '../../common/graph/render.js';
import { resolveImport } from '../../common/graph/workspace.js';
import { GraphEditorInput } from './graphEditorInput.js';
import { WorkspaceGraphReader } from './workspaceGraphReader.js';
import { IGraphLanguageService } from './graphLanguageService.js';
import { patchSvgElement, svgElement } from './svgElement.js';

/** The setting that picks curved or straight cords. */
const CORD_STYLE_SETTING = 'opaqueGraph.cordStyle';

/** Wait after a change of the text or the cursor before the graph is read again. */
const READ_DELAY = 150;

/** What a graph input opens with. */
export interface IGraphEditorOptions extends ITextEditorOptions {
	/** Repository level: the folder box to open, as a path from the workspace folder with '/'. */
	readonly folder?: string;
	/** The level of the input an untyped open makes; 'function' when missing. */
	readonly level?: GraphLevel;
}

/** The graph read from one model version, and the boxes opened in it. */
interface GraphState {
	top: Graph;
	version: number; // the model version the graph was read from
	path: OpenStep[]; // the opened boxes and the branch shown of each, outermost first
}

/** The selected box or cord. */
type GraphSelection = { kind: 'box'; id: number } | { kind: 'cord'; from: number; to: number; name: string } | { kind: 'port'; box: number; side: 'in' | 'out'; name: string };

/** The cord being dragged from an outlet, or from an inlet (then `from` is the box that reads it and a drop on empty space adds the line that makes its value). */
interface Draft {
	inlet: boolean;
	from: number;
	name: string;
	start: { x: number; y: number };
	/** Where the pointer went down, in client pixels. */
	origin: { x: number; y: number };
	/** Whether the pointer has moved far enough for this to be a drag and not a click. */
	moved: boolean;
	svg: SVGSVGElement;
	path: SVGPathElement;
}

/** A box being dragged to a new position. */
interface BoxDrag {
	id: number;
	key: string;
	graphKey: string;
	names: string[];
	start: { x: number; y: number };
	offset: { x: number; y: number };
	svg: SVGSVGElement;
	originalPositions: Positions;
	moved: boolean;
}

/** What a code box's editor shows: a range of lines of the file, and where it sits in the graph. */
interface CodeBoxOptions {
	firstLine: number;
	lastLine: number;
	position: { lineNumber: number; column: number };
	origin: { x: number; y: number } | undefined;
	width: number;
	maxLines: number;
	/** Set for a new line: it is removed when left empty or untouched, and its name is selected. */
	newLine?: { insertedLine: string; name: { start: number; end: number } | undefined; at: { x: number; y: number } | undefined };
}

/** The pane-owned code editor for a range of lines, before the graph is read again. */
class NewBoxEditor {
	readonly store = new DisposableStore();
	height = 0;

	dispose(): void {
		this.store.dispose();
	}
}

/** Maximum number of visible lines for the new-box editor. */
const NEW_BOX_MAX_LINES = 5;
/** Maximum number of visible lines for the editor of an existing box; it scrolls beyond that. */
const EDIT_BOX_MAX_LINES = 12;
/** Width of the new-box editor. */
const NEW_BOX_WIDTH = 320;
/** Space between a box and a new-box editor below it. */
const NEW_BOX_GAP_BELOW = 20;
/** Smallest height of the new-box editor. */
const NEW_BOX_MIN_HEIGHT = 24;
/** Pointer movement in pixels under which a press on the empty canvas is a click, not a pan. */
const PAN_THRESHOLD = 3;
/** How far, in pixels, a press on an outlet moves before it is a drag that draws a cord and not a click that selects the port. */
const DRAG_THRESHOLD = 3;
/** The pointer moves of this many milliseconds before the release give the speed the canvas keeps scrolling at. */
const PAN_VELOCITY_WINDOW = 100;
/** Share of the speed kept after each frame of this many milliseconds. */
const PAN_FRICTION = 0.95;
const PAN_FRAME = 16;
/** The momentum ends under this speed, in pixels per millisecond. */
const PAN_MIN_SPEED = 0.05;
/** The smallest and the largest zoom of the drawing. */
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
/** One step of a zoom button or key, and of one wheel notch (a deltaY of 100): the zoom grows or shrinks by this factor. */
const ZOOM_STEP = 1.1;
/** The smallest zoom at which the first view of a level should still fit the pane. */
const FIT_ZOOM = 0.75;
/** The narrowest a row of boxes is wrapped to, in pixels, however narrow the pane is. */
const MIN_ROW_WIDTH = 500;
const WHEEL_NOTCH = 100;

/** A pointer position at a time, kept to measure the speed of a pan. */
interface PanSample {
	time: number;
	x: number;
	y: number;
}

/** The pointer speed over the samples within `PAN_VELOCITY_WINDOW` of `now`, in pixels per millisecond. */
function panVelocity(samples: readonly PanSample[], now: number): { x: number; y: number } {
	const recent = samples.filter(sample => now - sample.time <= PAN_VELOCITY_WINDOW);
	const first = recent[0];
	const last = recent.at(-1);
	if (!first || !last || last.time === first.time) {
		return { x: 0, y: 0 };
	}
	const elapsed = last.time - first.time;
	return { x: (last.x - first.x) / elapsed, y: (last.y - first.y) / elapsed };
}

/**
 * Editor pane that shows the function at the cursor as boxes joined by cords. Each gesture is one text edit.
 */
export class GraphEditor extends EditorPane {

	static readonly ID = 'workbench.editor.opaqueGraph';

	private _root: HTMLElement | undefined;
	private _title: HTMLElement | undefined;
	private _graph: HTMLElement | undefined;
	/** Shows the zoom as a percent. */
	private _zoomLevel: HTMLElement | undefined;
	/** The zoom of the drawing, from `MIN_ZOOM` to `MAX_ZOOM`. */
	private _zoom = 1;
	/** The size of the drawing at zoom 1. */
	private _drawingSize: { width: number; height: number } | undefined;

	/** The offset whose function is shown, per file. */
	private readonly _offsets = new ResourceMap<number>();
	private _textModel: IResolvedTextEditorModel | undefined;
	private _state: GraphState | undefined;
	/** What is drawn now, so a read that changes nothing keeps the drawing, the selection and a drag. */
	private _drawn: string | undefined;
	/** The tree the drawing was built from, so a drag can change only what moved instead of building the drawing again. */
	private _drawnTree: SvgNode | undefined;
	private _reads = 0;
	private _selection: GraphSelection | undefined;
	private _draft: Draft | undefined;
	private _boxDrag: BoxDrag | undefined;
	/** A drag ends with a click on the common ancestor; that click must not clear the selection. */
	private _suppressClick = false;
	private readonly _newBox = this._register(new MutableDisposable<NewBoxEditor>());
	private readonly _storageKey = 'opaqueGraph.positions';
	private readonly _colourStorageKey = 'opaqueGraph.cordColours';
	private readonly _positionsByGraph = new Map<string, Positions>();
	/** A new box made at a point: the offset of its line and the point, until the graph is read again. */
	private _newBoxPlace: { offset: number; at: { x: number; y: number } } | undefined;

	private readonly _inputDisposables = this._register(new DisposableStore());
	private readonly _dragListeners = this._register(new MutableDisposable<DisposableStore>());
	/** The pointer listeners of a pan, then its momentum frames. */
	private readonly _panStore = this._register(new MutableDisposable<DisposableStore>());
	/** Removes the animation class from the drawing when its animation ends. */
	private readonly _animationEnd = this._register(new MutableDisposable());
	private readonly _readScheduler = this._register(new RunOnceScheduler(() => this._read(), READ_DELAY));
	/** Reads the boxes of a folder: created in the constructor, so its services are not fetched later. */
	private readonly _workspaceReader: WorkspaceGraphReader;
	/** The read of a workspace graph in progress: a later read or clearing the input cancels it. */
	private readonly _workspaceRead = this._register(new MutableDisposable<CancellationTokenSource>());
	/** The folder the repository graph opens at, until its read has used it. */
	private _pendingFolder: string | undefined;

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService private readonly _storageService: IStorageService,
		@ITextModelService private readonly _textModelService: ITextModelService,
		@IGraphLanguageService private readonly _graphLanguageService: IGraphLanguageService,
		@ICodeEditorService private readonly _codeEditorService: ICodeEditorService,
		@IEditorService private readonly _editorService: IEditorService,
		@ILanguageFeaturesService private readonly _languageFeaturesService: ILanguageFeaturesService,
		@ILanguageConfigurationService private readonly _languageConfigurationService: ILanguageConfigurationService,
		@INotificationService private readonly _notificationService: INotificationService,
		@IQuickInputService private readonly _quickInputService: IQuickInputService,
		@IConfigurationService private readonly _configurationService: IConfigurationService,
		@IInstantiationService private readonly _instantiationService: IInstantiationService,
		@IHoverService private readonly _hoverService: IHoverService,
		@IContextMenuService private readonly _contextMenuService: IContextMenuService,
		@ICommandService private readonly _commandService: ICommandService,
		@IWorkspaceContextService private readonly _workspaceContextService: IWorkspaceContextService,
		@IFileService private readonly _fileService: IFileService,
	) {
		super(GraphEditor.ID, group, telemetryService, themeService, _storageService);
		this._workspaceReader = this._register(_instantiationService.createInstance(WorkspaceGraphReader));
		this._register(_configurationService.onDidChangeConfiguration(event => {
			if (event.affectsConfiguration(CORD_STYLE_SETTING)) {
				this._draw();
			}
		}));
	}

	protected createEditor(parent: HTMLElement): void {
		const root = this._root = append(parent, $('.opaque-graph-editor'));
		root.tabIndex = 0;
		const titleRow = append(root, $('.title-row'));
		const title = this._title = append(titleRow, $('.title'));
		this._addButton(titleRow, 'show-code', localize('opaqueGraph.showCode', "Show Code"), Codicon.code, () => void this._commandService.executeCommand('opaqueGraph.toggle'));
		this._addButton(titleRow, 'tidy', localize('opaqueGraph.tidyHover', "Tidy: Sort Boxes and Untangle Cords"), Codicon.layout, () => this.tidy());
		this._createZoomControls(root);
		const graph = this._graph = append(root, $('.graph'));

		this._register(addDisposableListener(title, EventType.CLICK, event => {
			const crumb = event.target instanceof Element ? event.target.closest('[data-depth], [data-folder], [data-file], [data-branch]') : null;
			if (!crumb) {
				return;
			}
			const folder = crumb.getAttribute('data-folder');
			if (crumb.hasAttribute('data-branch')) {
				this._showBranch(Number(crumb.getAttribute('data-branch')));
			} else if (folder !== null) {
				this._goToFolder(folder);
			} else if (crumb.hasAttribute('data-file')) {
				void this._replaceWithFile();
			} else {
				this._closeTo(Number(crumb.getAttribute('data-depth')));
			}
		}));
		// Any new press or wheel turn stops the momentum of a pan.
		this._register(addDisposableListener(root, EventType.POINTER_DOWN, () => this._panStore.clear(), true));
		this._register(addDisposableListener(root, EventType.WHEEL, event => {
			this._panStore.clear();
			this._onWheel(event);
		}, { passive: false }));
		this._register(addDisposableListener(graph, EventType.POINTER_DOWN, event => this._onPointerDown(event)));
		this._register(addDisposableListener(graph, EventType.CLICK, event => this._onClick(event)));
		this._register(addDisposableListener(graph, EventType.MOUSE_OVER, event => this._showPortHover(event)));
		// The empty canvas around the drawing is the pane itself: a click there clears the selection too.
		this._register(addDisposableListener(root, EventType.CLICK, event => {
			if (event.target === root) {
				this._onClick(event);
			}
		}));
		this._register(addDisposableListener(root, EventType.DBLCLICK, event => this._onDoubleClick(event)));
		this._register(addDisposableListener(graph, EventType.CONTEXT_MENU, event => this._onContextMenu(event)));
		this._register(addDisposableListener(root, EventType.KEY_DOWN, event => this._onKeyDown(event)));
	}

	/** Adds a 22 px icon button to `parent`, with a delayed hover; `className` is its class. Without an icon it holds text. */
	private _addButton(parent: HTMLElement, className: string, label: string, icon: ThemeIcon | undefined, run: () => void): HTMLButtonElement {
		const button = append(parent, $<HTMLButtonElement>(`button.${className}`, { 'aria-label': label }));
		if (icon) {
			append(button, $('span' + ThemeIcon.asCSSSelector(icon)));
		}
		this._register(this._hoverService.setupDelayedHover(button, { content: label }));
		this._register(addDisposableListener(button, EventType.CLICK, run));
		return button;
	}

	/** Adds the card with Zoom Out, the zoom level, Zoom In and Fit, floating in the bottom-right corner of the pane. */
	private _createZoomControls(root: HTMLElement): void {
		const anchor = append(root, $('.zoom-anchor'));
		const card = append(anchor, $('.zoom-controls'));
		this._addButton(card, 'zoom-button', localize('opaqueGraph.zoomOut', "Zoom Out"), Codicon.zoomOut, () => this._zoomTo(this._zoom / ZOOM_STEP));
		this._zoomLevel = this._addButton(card, 'zoom-percent', localize('opaqueGraph.zoomReset', "Reset Zoom"), undefined, () => this._zoomTo(1));
		this._addButton(card, 'zoom-button', localize('opaqueGraph.zoomIn', "Zoom In"), Codicon.zoomIn, () => this._zoomTo(this._zoom * ZOOM_STEP));
		this._addButton(card, 'zoom-button', localize('opaqueGraph.zoomFit', "Fit"), Codicon.screenFull, () => this._fit());
		// A click leaves the focus on the button; the keys of the graph need it back on the pane.
		this._register(addDisposableListener(card, EventType.CLICK, () => root.focus()));
		this._applyZoom();
	}

	/** Ctrl+wheel (Cmd on macOS) zooms around the pointer; a plain wheel scrolls. A wheel turn over a code box is left to it. */
	private _onWheel(event: WheelEvent): void {
		const isInCodeBox = event.target instanceof Element && event.target.closest('.new-box');
		if (!(event.ctrlKey || event.metaKey) || isInCodeBox) {
			return;
		}
		event.preventDefault();
		// A notch is one step; the small deltas of a trackpad pinch give small steps.
		const notches = Math.min(1, Math.abs(event.deltaY) / WHEEL_NOTCH);
		this._zoomTo(this._zoom * ZOOM_STEP ** (-Math.sign(event.deltaY) * notches), { x: event.clientX, y: event.clientY });
	}

	/** Sets the zoom (within its limits) and keeps the drawing point under `anchor` (client coordinates; the middle of the pane by default) where it is. */
	private _zoomTo(zoom: number, anchor?: { x: number; y: number }): void {
		const next = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
		const root = this._root;
		const svg = this._drawing();
		if (next === this._zoom) {
			return;
		}
		if (!root || !svg) {
			this._zoom = next;
			this._applyZoom();
			return;
		}
		const rootBox = root.getBoundingClientRect();
		const at = anchor ?? { x: rootBox.left + root.clientWidth / 2, y: rootBox.top + root.clientHeight / 2 };
		const before = svg.getBoundingClientRect();
		const drawingPoint = { x: (at.x - before.left) / this._zoom, y: (at.y - before.top) / this._zoom };
		this._zoom = next;
		this._applyZoom();
		const after = svg.getBoundingClientRect();
		root.scrollLeft += after.left + drawingPoint.x * next - at.x;
		root.scrollTop += after.top + drawingPoint.y * next - at.y;
	}

	/** The drawing: the first child of the graph; a code box is added after it. */
	private _drawing(): SVGElement | undefined {
		const drawing = this._graph?.firstElementChild;
		return drawing && isSVGElement(drawing) ? drawing : undefined;
	}

	/** Zooms so the whole drawing shows in the visible area (never above 100 %, nor below `minZoom`), and scrolls to its top-left. */
	private _fit(minZoom = 0): void {
		const root = this._root;
		const graph = this._graph;
		const size = this._drawingSize;
		if (!root || !graph || !size) {
			return;
		}
		const graphTop = graph.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
		this._zoomTo(Math.max(minZoom, Math.min(1, root.clientWidth / size.width, (root.clientHeight - graphTop) / size.height)));
		root.scrollLeft = 0;
		root.scrollTop = 0;
	}

	/** Scales the drawing to the zoom: the browser draws the `viewBox` at the larger size, so pointer conversions stay right. Also shows the zoom level. */
	private _applyZoom(): void {
		if (this._zoomLevel) {
			this._zoomLevel.textContent = localize('opaqueGraph.zoomPercent', "{0} %", Math.round(this._zoom * 100));
		}
		const svg = this._drawing();
		const size = this._drawingSize;
		if (!svg || !size) {
			return;
		}
		svg.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
		svg.setAttribute('width', String(size.width * this._zoom));
		svg.setAttribute('height', String(size.height * this._zoom));
	}

	override async setInput(input: GraphEditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		this._inputDisposables.clear();
		this._cancelWorkspaceRead();
		this._textModel = undefined;
		this._state = undefined;
		this._selection = undefined;
		this._zoom = 1;
		this._applyZoom();
		if (input.level === 'repository') {
			this._pendingFolder = (options as IGraphEditorOptions | undefined)?.folder;
			await this._read();
			return;
		}

		const reference = await this._textModelService.createModelReference(input.resource);
		if (token.isCancellationRequested || this.input !== input) {
			reference.dispose();
			return;
		}
		this._inputDisposables.add(reference);
		this._textModel = reference.object;
		const model = reference.object.textEditorModel;
		this._rememberSelection(model, options);

		this._inputDisposables.add(model.onDidChangeContent(() => this._readScheduler.schedule()));

		// The function graph follows the cursor of any text editor showing the same file; the file graph shows the whole file.
		if (input.level === 'function') {
			const cursorListeners = this._inputDisposables.add(new DisposableMap<ICodeEditor>());
			const followCursor = (editor: ICodeEditor) => cursorListeners.set(editor, editor.onDidChangeCursorPosition(event => {
				if (isEqual(editor.getModel()?.uri, input.resource)) {
					this._offsets.set(model.uri, model.getOffsetAt(event.position));
					this._readScheduler.schedule();
				}
			}));
			this._codeEditorService.listCodeEditors().forEach(followCursor);
			this._inputDisposables.add(this._codeEditorService.onCodeEditorAdd(followCursor));
			this._inputDisposables.add(this._codeEditorService.onCodeEditorRemove(editor => cursorListeners.deleteAndDispose(editor)));
		}

		await this._read();
	}

	override setOptions(options: IEditorOptions | undefined): void {
		super.setOptions(options);
		const folder = (options as IGraphEditorOptions | undefined)?.folder;
		if (this._state && folder !== undefined && this.input instanceof GraphEditorInput && this.input.level === 'repository') {
			this._state.path = folderSteps(this._state.top, folder);
			this._draw();
			return;
		}
		const model = this._textModel?.textEditorModel;
		if (model && this.input instanceof GraphEditorInput && this.input.level === 'function' && this._rememberSelection(model, options)) {
			// Opened again at another place, such as a callee in this file: show that function from its top.
			if (this._state) {
				this._state.path = [];
			}
			this._read();
		}
	}

	override clearInput(): void {
		this._inputDisposables.clear();
		this._readScheduler.cancel();
		this._cancelDrag();
		this._panStore.clear();
		this._animationEnd.clear();
		this._newBox.clear();
		this._newBoxPlace = undefined;
		this._cancelWorkspaceRead();
		this._textModel = undefined;
		this._state = undefined;
		this._selection = undefined;
		this._drawn = undefined;
		this._drawnTree = undefined;
		this._drawingSize = undefined;
		this._zoom = 1;
		this._applyZoom();
		this._reads++;
		if (this._title && this._graph) {
			reset(this._title);
			reset(this._graph);
		}
		super.clearInput();
	}

	override focus(): void {
		super.focus();
		this._root?.focus();
	}

	layout(dimension: Dimension): void {
		if (this._root) {
			size(this._root, dimension.width, dimension.height);
		}
	}

	/** Forgets the boxes the user dragged in the shown graph, and draws its automatic layout again. */
	tidy(): void {
		const shown = this._shownGraph();
		if (!shown || this._textModel?.textEditorModel.getLanguageId() === 'markdown') {
			return;
		}
		this._setPositions(shown.key, {});
		this._storePositions(shown.key);
		this._draw();
	}

	/** Stores the start of the selection in the options as the offset to show; false when the options have none. */
	private _rememberSelection(model: ITextModel, options: IEditorOptions | undefined): boolean {
		const selection: ITextEditorSelection | undefined = (options as ITextEditorOptions | undefined)?.selection;
		if (!selection) {
			return false;
		}
		this._offsets.set(model.uri, model.getOffsetAt({ lineNumber: selection.startLineNumber, column: selection.startColumn }));
		return true;
	}

	/** Whether the graph is read-only: a Markdown plan, a repository or file graph, or a script graph. Every action that would change the text does nothing. */
	private _isReadOnlyGraph(): boolean {
		return (this.input instanceof GraphEditorInput && this.input.level !== 'function') || this._textModel?.textEditorModel.getLanguageId() === 'markdown' || this._state?.top.script === true;
	}

	/** The model version the shown graph is read from; 0 for a workspace graph, which has no text model. */
	private _version(): number {
		return this._textModel?.textEditorModel.getVersionId() ?? 0;
	}

	/** Cancels the read of a workspace graph in progress. */
	private _cancelWorkspaceRead(): void {
		this._workspaceRead.value?.cancel();
		this._workspaceRead.clear();
	}

	/** Reads the workspace graph of the input's folder and draws it. A later read, or clearing the input, cancels this one. */
	private async _readWorkspace(input: GraphEditorInput): Promise<void> {
		this._cancelWorkspaceRead();
		const source = this._workspaceRead.value = new CancellationTokenSource();
		const read = ++this._reads;
		this._showMessage(localize('opaqueGraph.workspaceReading', "Reading the workspace…"));
		let isListed = false;
		// Drawn twice: the boxes when the files are listed, then the cords. The second drawing keeps the open folder and the zoom.
		const show = (graph: Graph) => {
			if (read !== this._reads || this.input !== input) {
				return;
			}
			const path = isListed && this._state ? this._state.path : folderSteps(graph, this._pendingFolder ?? '');
			this._state = { top: graph, version: this._version(), path };
			this._pendingFolder = undefined;
			this._draw();
			if (!isListed) {
				isListed = true;
				this._fit(FIT_ZOOM);
			}
		};
		try {
			show(await this._workspaceReader.read(input.resource, source.token, show));
		} catch (error) {
			if (!isCancellationError(error) && read === this._reads && this.input === input) {
				this._state = undefined;
				this._showMessage(localize('opaqueGraph.workspaceFailed', "Could not read the workspace graph."));
			}
		}
	}

	/** Reads the graph at the remembered offset and draws it. A later read wins over an earlier one still running. */
	private async _read(): Promise<void> {
		const input = this.input;
		if (!(input instanceof GraphEditorInput)) {
			return;
		}
		if (input.level === 'repository') {
			await this._readWorkspace(input);
			return;
		}
		const model = this._textModel?.textEditorModel;
		if (!model) {
			return;
		}
		this._readScheduler.cancel();
		const read = ++this._reads;
		const version = this._version();
		let graph: Graph | undefined;
		try {
			if (model.getLanguageId() === 'markdown') {
				graph = readPlan(model.getValue(), basename(input.resource));
			} else if (input.level === 'file') {
				graph = await this._readFileGraph(input, model);
			} else {
				graph = await this._graphLanguageService.readGraph(model.getValue(), model.getLanguageId(), basename(input.resource), this._offsets.get(model.uri) ?? 0);
			}
		} catch {
			if (read === this._reads && this.input === input) {
				this._state = undefined;
				this._showMessage(localize('opaqueGraph.noGrammar', "No graph view for {0} yet.", model.getLanguageId()));
			}
			return;
		}
		if (read !== this._reads || this.input !== input) {
			return;
		}
		if (!graph) {
			this._state = undefined;
			this._showMessage(input.level === 'file'
				? localize('opaqueGraph.noFileGraph', "Could not read the functions of this file.")
				: localize('opaqueGraph.noFunction', "No function at the cursor."));
			return;
		}
		const isFirstDraw = !this._state;
		this._state = { top: graph, version, path: this._state?.path ?? [] };
		this._keepNewBoxPlace(model);
		this._draw();
		if (isFirstDraw) {
			this._fit(FIT_ZOOM); // the first view shows every box, unless that makes the labels too small to read
		}
	}

	/** Reads the file's functions, classes and imports as one graph, and sets `file` on each import that names a file next to it. */
	private async _readFileGraph(input: GraphEditorInput, model: ITextModel): Promise<Graph | undefined> {
		const name = basename(input.resource);
		const parsed = await this._graphLanguageService.withTree(model.getValue(), model.getLanguageId(), name, (root, table) => ({
			graph: fileGraph(root, table, name),
			rules: table.modulePaths,
		}));
		if (!parsed) {
			return undefined;
		}
		await this._linkImports(input, parsed.graph, parsed.rules);
		return parsed.graph;
	}

	/** Sets `file` (a path from the workspace folder) on each import box of `graph` whose module names a file near the input's file. */
	private async _linkImports(input: GraphEditorInput, graph: Graph, rules: ModulePaths | undefined): Promise<void> {
		const workspaceFolder = this._workspaceContextService.getWorkspaceFolder(input.resource);
		const fromFile = workspaceFolder && extUri.relativePath(workspaceFolder.uri, input.resource);
		if (!workspaceFolder || !fromFile || !rules) {
			return;
		}
		const files = new Set<string>();
		// shortcut: only the file's folder and its parent are searched, upgrade with the repository file list
		for (const folder of [dirname(input.resource), dirname(dirname(input.resource))]) {
			const stat = await this._fileService.resolve(folder).catch(() => undefined);
			for (const child of stat?.children ?? []) {
				const path = child.isFile ? extUri.relativePath(workspaceFolder.uri, child.resource) : undefined;
				// The parent of a file in the workspace root lies outside the workspace folder.
				if (path !== undefined && !path.startsWith('..')) {
					files.add(path);
				}
			}
		}
		// An import box is a box without a kind: the functions and holders have one.
		for (const box of graph.boxes.filter(entry => entry.kind === undefined)) {
			const file = resolveImport(box.label, fromFile, files, rules);
			if (file !== undefined) {
				box.file = file;
			}
		}
	}

	/** Keeps the box that a new box made at a point started, at that point, once the graph shows the text of its line. */
	private _keepNewBoxPlace(model: ITextModel): void {
		const pending = this._newBoxPlace;
		const shown = this._shownGraph();
		if (!pending || !shown || this._state?.version !== model.getVersionId()) {
			return;
		}
		this._newBoxPlace = undefined;
		const line = model.getPositionAt(pending.offset).lineNumber;
		const box = shown.graph.boxes.find(entry => model.getPositionAt(entry.start).lineNumber === line);
		if (!box) {
			return;
		}
		const positions = this._readPositions(shown.key);
		positions[boxKey(box, shown.graph.boxes)] = { x: Math.max(0, pending.at.x), y: Math.max(0, pending.at.y) };
		this._setPositions(shown.key, positions);
		this._storePositions(shown.key);
	}

	private _showMessage(text: string): void {
		if (!this._title || !this._graph || this._drawn === text) {
			return;
		}
		this._drawn = text;
		this._drawnTree = undefined;
		this._cancelDrag();
		this._title.textContent = text;
		reset(this._graph);
		this._paintSelection();
	}

	/** Draws the shown graph: the top graph, or the chosen branch of the last opened box. */
	private _draw(): void {
		const shown = this._shownGraph();
		if (!shown || !this._title || !this._graph) {
			return;
		}
		const layout = this._layoutShownGraph(shown.graph, shown.key);
		// Routing every cord on each pointer move makes a drag stutter: cords go around boxes again when the box is dropped.
		const cordStyle: CordStyle = this._configurationService.getValue(CORD_STYLE_SETTING) === 'straight' ? 'straight' : 'curved';
		const tree = renderTree(shown.graph, layout, !this._boxDrag?.moved, cordStyle);
		const input = this.input instanceof GraphEditorInput ? this.input : undefined;
		const drawn = JSON.stringify([input?.level, shown.key, tree]);
		if (drawn === this._drawn) {
			return;
		}
		const previousTree = this._drawnTree;
		this._drawn = drawn;
		this._drawnTree = tree;
		this._drawingSize = { width: layout.width, height: layout.height };
		if (!this._boxDrag) {
			this._cancelDrag();
		}

		// Every crumb but the last goes back to its graph: the levels above first, then the opened boxes.
		const crumbs: Array<HTMLElement | string> = [];
		for (const crumb of input ? this._levelCrumbs(input) : []) {
			if (crumbs.length > 0) {
				crumbs.push(' › ');
			}
			crumbs.push(crumb);
		}
		for (const [depth, name] of shown.names.entries()) {
			if (crumbs.length > 0) {
				crumbs.push(' \u203a ');
			}
			crumbs.push(depth < shown.names.length - 1 ? $('span.crumb', { 'data-depth': String(depth) }, name) : name);
		}
		crumbs.push(...this._branchCrumbs(shown.opened.at(-1)));
		// An empty graph keeps its breadcrumb, so the levels above stay one click away.
		if (shown.graph.boxes.length === 0) {
			crumbs.push(' — ', localize('opaqueGraph.emptyGraph', "nothing to draw"));
		}
		reset(this._title, ...crumbs);
		const drawing = this._graph.firstElementChild;
		if (this._boxDrag && previousTree && drawing && patchSvgElement(drawing, previousTree, tree)) {
			// A box drag changes positions only: the same elements stay, with new coordinates.
		} else if (this._newBox.value) {
			// Replace only the drawing: taking the code box out of the page would blur it, which closes it.
			this._graph.firstElementChild?.replaceWith(svgElement(tree));
		} else {
			reset(this._graph, svgElement(tree));
		}
		this._applyZoom();
		this._paintSelection();
	}

	private _findSelected(): Element | null {
		const selection = this._selection;
		if (!selection || !this._graph) {
			return null;
		}
		if (selection.kind === 'box') {
			return this._graph.querySelector(`g.box[data-id="${selection.id}"]`);
		}
		if (selection.kind === 'port') {
			return Array.from(this._graph.querySelectorAll('circle[data-side]')).find(port =>
				port.getAttribute('data-box') === String(selection.box)
				&& port.getAttribute('data-side') === selection.side
				&& port.getAttribute('data-name') === selection.name
			) ?? null;
		}
		return Array.from(this._graph.querySelectorAll('path.cord')).find(cord =>
			cord.getAttribute('data-from') === String(selection.from)
			&& cord.getAttribute('data-to') === String(selection.to)
			&& cord.getAttribute('data-name') === selection.name
		) ?? null;
	}

	/** Marks the selected element again after a redraw; forgets the selection when it is gone. */
	private _paintSelection(): void {
		this._graph?.querySelectorAll('.selected').forEach(element => element.classList.remove('selected'));
		const element = this._findSelected();
		if (element) {
			element.classList.add('selected');
		} else {
			this._selection = undefined;
		}
		this._paintCords();
	}

	/** Lights the cords from and to the selected box, the cords at the selected port, and the selected cord. Pointing at something lights nothing. */
	private _paintCords(): void {
		const selection = this._selection;
		const selectedBox = selection?.kind === 'box' ? selection.id : undefined;
		const colours = this._shownCordColours();
		// Cords and their counts are direct children of the drawing; the inner drawings of group boxes light by hover in the stylesheet.
		for (const cord of this._drawing()?.children ?? []) {
			if (!cord.hasAttribute('data-from')) {
				continue;
			}
			const from = Number(cord.getAttribute('data-from'));
			const to = Number(cord.getAttribute('data-to'));
			const atPort = selection?.kind === 'port' && (selection.side === 'out'
				? from === selection.box && cord.getAttribute('data-name') === selection.name
				: to === selection.box && cord.getAttribute('data-to-port') === selection.name);
			// A selected stub cord stays whole: its hit area and count light with it.
			const selected = selection?.kind === 'cord' && selection.from === from && selection.to === to && selection.name === cord.getAttribute('data-name');
			cord.classList.toggle('lit', from === selectedBox || to === selectedBox || atPort || selected);
			const colour = colours.get(`${from}>${to} ${cord.getAttribute('data-name')}`);
			if (colour) {
				cord.setAttribute('data-colour', colour);
			} else {
				cord.removeAttribute('data-colour');
			}
		}
	}

	/** The switch between the branches of the last opened box: one crumb per branch, the shown one marked. A box with one branch has none. */
	private _branchCrumbs(last: OpenedStep | undefined): HTMLElement[] {
		const branches = last?.box.branches ?? [];
		if (!last || branches.length < 2) {
			return [];
		}
		return branches.map((branch, index) => {
			const isShown = index === last.branch;
			const attributes = { 'data-branch': String(index), ...(isShown && { 'aria-current': 'true' }) };
			return $(isShown ? 'span.crumb.branch-crumb.current' : 'span.crumb.branch-crumb', attributes, branchTitle(branch.name) || String(index + 1));
		});
	}

	/** Shows another branch of the last opened box. */
	private _showBranch(branch: number): void {
		const state = this._state;
		const last = state?.path.at(-1);
		if (!state || !last || last.branch === branch) {
			return;
		}
		state.path = [...state.path.slice(0, -1), { id: last.id, branch }];
		this._selection = undefined; // the ids of the other graph mean other boxes
		this._draw();
		this._fit(FIT_ZOOM);
	}

	private _shownGraph(): { graph: Graph; opened: OpenedStep[]; names: string[]; key: string } | undefined {
		const state = this._state;
		const input = this.input;
		if (!state || !(input instanceof GraphEditorInput)) {
			return undefined;
		}
		const opened = openedSteps(state.top, state.path);
		state.path = opened.map(step => ({ id: step.box.id, branch: step.branch }));
		const graph = opened.at(-1)?.graph ?? state.top;
		const names = [state.top.name, ...opened.map(step => step.box.label)];
		const keyNames = [state.top.name, ...opened.map(step => stepKeyName(step.box, step.branch))];
		return { graph, opened, names, key: this._graphKey(input, keyNames) };
	}

	private _graphKey(input: GraphEditorInput, names: readonly string[]): string {
		return `${input.level}::${input.resource.toString()}::${names.join(' › ')}`;
	}

	/**
	 * The crumbs of the levels above the graph's own name: the workspace folder and the folders down to the file, then the file for a function graph.
	 * A repository graph of the workspace folder itself has none: its own name is the workspace folder.
	 */
	private _levelCrumbs(input: GraphEditorInput): HTMLElement[] {
		const crumbs: HTMLElement[] = [];
		const workspaceFolder = this._workspaceContextService.getWorkspaceFolder(input.resource);
		if (workspaceFolder && !(input.level === 'repository' && isEqual(input.resource, workspaceFolder.uri))) {
			crumbs.push($('span.crumb', { 'data-folder': '' }, workspaceFolder.name));
			const folders = extUri.relativePath(workspaceFolder.uri, dirname(input.resource))?.split('/').filter(part => part !== '') ?? [];
			folders.forEach((segment, index) => crumbs.push($('span.crumb', { 'data-folder': folders.slice(0, index + 1).join('/') }, segment)));
		}
		if (input.level === 'function') {
			crumbs.push($('span.crumb', { 'data-file': '' }, basename(input.resource)));
		}
		return crumbs;
	}

	/** Replaces this graph's input with the one of another level, in the same tab. Dirty text is kept: the file's model survives while it stays open. */
	private async _replaceInput(level: GraphLevel, resource: URI, options?: IGraphEditorOptions): Promise<void> {
		const current = this.input;
		if (!(current instanceof GraphEditorInput)) {
			return;
		}
		// The level travels in the options: the resolver makes the input of the right level from them.
		const replacementOptions: IGraphEditorOptions = { ...options, override: GraphEditorInput.EDITOR_ID, level };
		await this._editorService.replaceEditors([{
			editor: current,
			replacement: { resource, options: replacementOptions },
			forceReplaceDirty: isEqual(current.resource, resource),
		}], this.group);
	}

	/** Shows the repository graph of the file's workspace folder, with the folder `folder` (from it, with '/') opened. */
	private _goToFolder(folder: string): void {
		const input = this.input;
		const workspaceFolder = input instanceof GraphEditorInput ? this._workspaceContextService.getWorkspaceFolder(input.resource) : undefined;
		if (workspaceFolder) {
			void this._replaceInput('repository', workspaceFolder.uri, { folder });
		}
	}

	/** Shows the file graph of the current file. */
	private async _replaceWithFile(): Promise<void> {
		if (this.input instanceof GraphEditorInput) {
			await this._replaceInput('file', this.input.resource);
		}
	}

	/** Closes the opened boxes from `depth` on, so the graph at that depth shows again. */
	private _closeTo(depth: number): void {
		if (!this._state) {
			return;
		}
		const closedId = this._state.path[depth]?.id;
		this._state.path = this._state.path.slice(0, depth);
		const place = closedId === undefined ? undefined : this._placeOfBox(closedId);
		this._selection = undefined; // the ids of the other graph mean other boxes
		this._draw();
		this._fit(FIT_ZOOM);
		this._animateDrawing('opx-graph-close', place);
	}

	/** Goes one step up: closes the last opened box, else shows the parent level (function, file, repository). */
	up(): void {
		const input = this.input;
		const openedCount = this._state?.path.length ?? 0;
		if (!(input instanceof GraphEditorInput)) {
			return;
		}
		const step = upStep(input.level, openedCount);
		if (step === 'pop') {
			this._closeTo(openedCount - 1);
		} else if (step === 'file') {
			void this._replaceInput('file', input.resource);
		} else if (step === 'repository') {
			const workspaceFolder = this._workspaceContextService.getWorkspaceFolder(input.resource);
			// A file outside every workspace folder has no repository above it.
			const folder = workspaceFolder ? extUri.relativePath(workspaceFolder.uri, dirname(input.resource)) : undefined;
			if (workspaceFolder && folder !== undefined) {
				void this._replaceInput('repository', workspaceFolder.uri, { folder });
			}
		}
	}

	private _readAllPositions(): Record<string, Positions> {
		const raw = this._storageService.get(this._storageKey, StorageScope.WORKSPACE);
		if (!raw) {
			return {};
		}
		try {
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== 'object') {
				return {};
			}
			return parsed as Record<string, Positions>;
		} catch {
			return {};
		}
	}

	private _readPositions(graphKey: string): Positions {
		const cached = this._positionsByGraph.get(graphKey);
		if (cached) {
			return { ...cached };
		}
		const all = this._readAllPositions();
		// Keys saved before levels existed have no 'level::' prefix.
		const positions = all[graphKey] ?? all[graphKey.slice(graphKey.indexOf('::') + 2)] ?? {};
		this._positionsByGraph.set(graphKey, { ...positions });
		return { ...positions };
	}

	private _setPositions(graphKey: string, positions: Positions): void {
		this._positionsByGraph.set(graphKey, { ...positions });
	}

	private _storePositions(graphKey: string): void {
		const all = this._readAllPositions();
		const positions = this._positionsByGraph.get(graphKey) ?? {};
		all[graphKey] = { ...positions };
		this._storageService.store(this._storageKey, JSON.stringify(all), StorageScope.WORKSPACE, StorageTarget.MACHINE);
	}

	private _layoutShownGraph(graph: Graph, graphKey: string): Layout {
		const input = this.input;
		// A row wider than the pane at 75 % zoom continues below, so the first view of a level stays readable.
		const maxRowWidth = this._root ? Math.max(MIN_ROW_WIDTH, this._root.clientWidth / FIT_ZOOM) : undefined;
		if (!(input instanceof GraphEditorInput)) {
			return layoutGraph(graph, 1, maxRowWidth);
		}
		return placeBoxes(layoutGraph(graph, 1, maxRowWidth), graph, this._readPositions(graphKey));
	}

	private _onPointerDown(event: PointerEvent): void {
		this._suppressClick = false;
		const target = event.target instanceof Element ? event.target : null;
		const outlet = target?.closest('circle[data-side]') ?? null;
		const boxElement = target?.closest('g.box[data-id]') ?? null;
		const svg = this._graph?.querySelector('svg');
		if (!svg || event.button !== 0) {
			return;
		}
		if (outlet) {
			// preventDefault stops the browser from focusing the graph, which its keys need.
			event.preventDefault();
			this._root?.focus();
			this._cancelDrag();
			const path = svgElement({ tag: 'path', attributes: { class: 'draft' } }) as SVGPathElement;
			svg.appendChild(path);
			this._draft = {
				inlet: outlet.getAttribute('data-side') === 'in',
				from: Number(outlet.getAttribute('data-box')),
				name: outlet.getAttribute('data-name') ?? '',
				start: { x: Number(outlet.getAttribute('cx')), y: Number(outlet.getAttribute('cy')) },
				origin: { x: event.clientX, y: event.clientY },
				moved: false,
				svg,
				path,
			};
			const listeners = new DisposableStore();
			const targetWindow = getWindow(svg);
			listeners.add(addDisposableListener(targetWindow, EventType.POINTER_MOVE, (moveEvent: PointerEvent) => this._onDragMove(moveEvent)));
			listeners.add(addDisposableListener(targetWindow, EventType.POINTER_UP, (upEvent: PointerEvent) => this._onDragEnd(upEvent)));
			this._dragListeners.value = listeners;
			this._onDragMove(event);
			return;
		}
		const root = this._root;
		if (root && !boxElement && !target?.closest('[data-from], .new-box')) {
			// Empty canvas: a drag pans it; a press that does not move stays a click or a double-click.
			event.preventDefault();
			root.focus();
			this._startPan(root, event);
			return;
		}
		// An inlet is a drop target, not a handle.
		if (!boxElement || target?.closest('circle[data-side]')) {
			return;
		}
		event.preventDefault();
		this._root?.focus();
		const id = Number(boxElement.getAttribute('data-id'));
		const graph = this._shownGraph();
		const box = graph?.graph.boxes.find(entry => entry.id === id);
		if (!graph || !box) {
			return;
		}
		const place = this._layoutShownGraph(graph.graph, graph.key).places.get(id);
		if (!place) {
			return;
		}
		const point = this._svgPoint(svg, event);
		this._cancelDrag();
		this._boxDrag = {
			id,
			key: boxKey(box, graph.graph.boxes),
			graphKey: graph.key,
			names: graph.names,
			start: point,
			offset: { x: point.x - place.x, y: point.y - place.y },
			svg,
			originalPositions: this._readPositions(graph.key),
			moved: false,
		};
		const listeners = new DisposableStore();
		const targetWindow = getWindow(svg);
		listeners.add(addDisposableListener(targetWindow, EventType.POINTER_MOVE, (moveEvent: PointerEvent) => this._onBoxDragMove(moveEvent)));
		listeners.add(addDisposableListener(targetWindow, EventType.POINTER_UP, (upEvent: PointerEvent) => this._onBoxDragEnd(upEvent)));
		this._dragListeners.value = listeners;
	}

	/** Starts a pan: the pane scrolls with the pointer, and keeps scrolling after the release unless motion is reduced. */
	private _startPan(root: HTMLElement, event: PointerEvent): void {
		const targetWindow = getWindow(root);
		const store = new DisposableStore();
		this._panStore.value = store;
		const origin = { x: event.clientX, y: event.clientY, left: root.scrollLeft, top: root.scrollTop };
		const samples: PanSample[] = [{ time: event.timeStamp, x: origin.x, y: origin.y }];
		let moved = false;
		store.add(toDisposable(() => root.classList.remove('panning')));
		store.add(addDisposableListener(targetWindow, EventType.POINTER_MOVE, (moveEvent: PointerEvent) => {
			const dx = moveEvent.clientX - origin.x;
			const dy = moveEvent.clientY - origin.y;
			if (!moved && Math.hypot(dx, dy) < PAN_THRESHOLD) {
				return;
			}
			moved = true;
			root.classList.add('panning');
			root.scrollLeft = origin.left - dx;
			root.scrollTop = origin.top - dy;
			samples.push({ time: moveEvent.timeStamp, x: moveEvent.clientX, y: moveEvent.clientY });
			while (moveEvent.timeStamp - samples[0].time > PAN_VELOCITY_WINDOW) {
				samples.shift();
			}
		}));
		// A cancelled pointer (the system took it) ends the pan without momentum.
		store.add(addDisposableListener(targetWindow, 'pointercancel', () => store.clear()));
		store.add(addDisposableListener(targetWindow, EventType.POINTER_UP, (upEvent: PointerEvent) => {
			store.clear();
			if (!moved) {
				return;
			}
			// The click that follows a pan must not clear the selection.
			this._suppressClick = true;
			const pointer = panVelocity(samples, upEvent.timeStamp);
			const velocity = { x: -pointer.x, y: -pointer.y };
			if (!root.closest('.monaco-reduce-motion') && Math.hypot(velocity.x, velocity.y) >= PAN_MIN_SPEED) {
				this._glide(store, root, velocity);
			}
		}));
	}

	/** Keeps scrolling `root` at `velocity` (pixels per millisecond), slowing it every frame, until it is slow or the edge stops it. The frames are added to `store`. */
	private _glide(store: DisposableStore, root: HTMLElement, velocity: { x: number; y: number }): void {
		const targetWindow = getWindow(root);
		const frame = store.add(new MutableDisposable());
		let position = { x: root.scrollLeft, y: root.scrollTop };
		let previous = targetWindow.performance.now();
		const step = () => {
			const now = targetWindow.performance.now();
			const elapsed = now - previous;
			previous = now;
			position = { x: position.x + velocity.x * elapsed, y: position.y + velocity.y * elapsed };
			root.scrollLeft = position.x;
			root.scrollTop = position.y;
			// The browser keeps the scroll inside the content: a position it moved is an edge, which stops that direction.
			if (Math.abs(root.scrollLeft - position.x) > 1) {
				position.x = root.scrollLeft;
				velocity.x = 0;
			}
			if (Math.abs(root.scrollTop - position.y) > 1) {
				position.y = root.scrollTop;
				velocity.y = 0;
			}
			const slowing = PAN_FRICTION ** (elapsed / PAN_FRAME);
			velocity.x *= slowing;
			velocity.y *= slowing;
			if (Math.hypot(velocity.x, velocity.y) < PAN_MIN_SPEED) {
				this._panStore.clear();
				return;
			}
			frame.value = scheduleAtNextAnimationFrame(targetWindow, step);
		};
		frame.value = scheduleAtNextAnimationFrame(targetWindow, step);
	}

	private _svgPoint(svg: SVGSVGElement, event: MouseEvent): { x: number; y: number } {
		const matrix = svg.getScreenCTM();
		if (!matrix) {
			return { x: event.clientX, y: event.clientY };
		}
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		return { x: point.x, y: point.y };
	}

	private _onDragMove(event: PointerEvent): void {
		const draft = this._draft;
		if (!draft) {
			return;
		}
		if (!draft.moved && Math.hypot(event.clientX - draft.origin.x, event.clientY - draft.origin.y) < DRAG_THRESHOLD) {
			return;
		}
		draft.moved = true;
		const point = this._svgPoint(draft.svg, event);
		const bend = draft.inlet ? Math.min(-40, (point.y - draft.start.y) / 2) : Math.max(40, (point.y - draft.start.y) / 2);
		draft.path.setAttribute('d', `M ${draft.start.x} ${draft.start.y} C ${draft.start.x} ${draft.start.y + bend} ${point.x} ${point.y - bend} ${point.x} ${point.y}`);
	}

	private _onBoxDragMove(event: PointerEvent): void {
		const drag = this._boxDrag;
		if (!drag) {
			return;
		}
		const svg = this._graph?.querySelector('svg');
		if (!svg) {
			return;
		}
		drag.svg = svg;
		const point = this._svgPoint(svg, event);
		const distance = Math.hypot(point.x - drag.start.x, point.y - drag.start.y);
		if (!drag.moved && distance < 3) {
			return;
		}
		drag.moved = true;
		this._root?.classList.add('dragging-box');
		const positions = this._readPositions(drag.graphKey);
		// The drawing starts at 0, 0: a box left of or above it would be cut off.
		positions[drag.key] = { x: Math.max(0, point.x - drag.offset.x), y: Math.max(0, point.y - drag.offset.y) };
		this._setPositions(drag.graphKey, positions);
		this._draw();
	}

	private _onBoxDragEnd(event: PointerEvent): void {
		const drag = this._boxDrag;
		if (!drag) {
			return;
		}
		this._onBoxDragMove(event);
		this._dragListeners.clear();
		this._boxDrag = undefined;
		this._root?.classList.remove('dragging-box');
		if (drag.moved) {
			this._storePositions(drag.graphKey);
			this._draw();
			this._suppressClick = true;
			this._selection = { kind: 'box', id: drag.id };
			this._paintSelection();
		}
	}

	private _cancelBoxDrag(restore: boolean): void {
		const drag = this._boxDrag;
		this._dragListeners.clear();
		this._boxDrag = undefined;
		this._root?.classList.remove('dragging-box');
		if (drag && restore && drag.moved) {
			this._setPositions(drag.graphKey, drag.originalPositions);
			this._draw();
		}
	}

	private _cancelDrag(): void {
		this._draft?.path.remove();
		this._draft = undefined;
		this._cancelBoxDrag(false);
	}

	/** Dropping on a box passes the cord's value to it; dropping on an inlet makes that inlet read it instead (D25). */
	private _onDragEnd(event: PointerEvent): void {
		const draft = this._draft;
		if (!draft) {
			return;
		}
		this._cancelDrag();
		// A press that did not move is a click: the click that follows selects the port.
		if (!draft.moved) {
			return;
		}
		this._suppressClick = true;
		const target = getWindow(draft.svg).document.elementFromPoint(event.clientX, event.clientY);
		if (!target || !this._graph?.contains(target)) {
			return;
		}
		const box = target.closest('g.box[data-id]');
		if (!box) {
			if (draft.name !== '') {
				void this.addCodeBox(this._svgPoint(draft.svg, event), { box: draft.from, value: draft.name, inlet: draft.inlet });
			}
			return;
		}
		if (draft.inlet) {
			return;
		}
		const to = Number(box.getAttribute('data-id'));
		if (to === draft.from) {
			return;
		}
		const inlet = target.closest('circle[data-side="in"]')?.getAttribute('data-name') ?? undefined;
		// A value dropped on the port that names what the box calls becomes an argument: it never renames the callee.
		this._connectOutlet(draft.from, draft.name, to, inlet === this._shownBox(to)?.callee ? undefined : inlet);
	}

	/** Connects the outlet `name` of box `from` to box `to`, or to its inlet `inlet`. An outlet without a name asks for one first. */
	private _connectOutlet(from: number, name: string, to: number, inlet: string | undefined): void {
		if (name === '') {
			void this._nameValueAndConnect(from, to, inlet);
		} else {
			this._connect(to, name, inlet);
		}
	}

	/** The port circle at a stub, which is drawn at the port and so has the same place. */
	private _portOfStub(stub: Element): Element | undefined {
		const [, side, x, y] = /^(in|out):(.+),(.+)$/.exec(stub.getAttribute('data-stub') ?? '') ?? [];
		return Array.from(this._graph?.querySelectorAll('circle[data-side]') ?? []).find(port =>
			port.getAttribute('data-side') === side && Number(port.getAttribute('cx')) === Number(x) && Number(port.getAttribute('cy')) === Number(y)
		);
	}

	/** Pointing at a port shows what it is in a small hover box over it, as plugdata does. */
	private _showPortHover(event: MouseEvent): void {
		const port = event.target instanceof Element ? event.target.closest('circle[data-side]') : null;
		if (!port) {
			return;
		}
		const isInlet = port.getAttribute('data-side') === 'in';
		const name = port.getAttribute('data-name') ?? '';
		const isCallee = isInlet && this._shownBox(Number(port.getAttribute('data-box')))?.callee === name;
		const types = this._state?.top.types;
		const type = types && Object.hasOwn(types, name) ? types[name] : undefined;
		const boxId = port.getAttribute('data-box') ?? '';
		const mismatch = isInlet && !isCallee
			? [...(port.closest('svg')?.querySelectorAll('path.cord[data-expected]') ?? [])].find(cord => cord.getAttribute('data-to') === boxId && cord.getAttribute('data-to-port') === name)
			: undefined;
		const callee = mismatch ? this._shownBox(Number(boxId))?.label : undefined;
		const content = mismatch
			? localize('opaqueGraph.inletHoverMismatch', "Input: {0}: {1}, but {2} expects {3}", name, type ?? '?', callee ?? '?', mismatch.getAttribute('data-expected') ?? '')
			: isCallee
			? localize('opaqueGraph.calleeHover', "Input: {0}, what this box calls. A value dropped here is added as an argument.", name)
			: isInlet
			? type ? localize('opaqueGraph.inletHoverTyped', "Input: {0}: {1}", name, type) : localize('opaqueGraph.inletHover', "Input: {0}", name)
			: name ? type ? localize('opaqueGraph.outletHoverTyped', "Output: {0}: {1}", name, type) : localize('opaqueGraph.outletHover', "Output: {0}", name) : localize('opaqueGraph.unnamedOutletHover', "Output without a name: patch it to name the value");
		this._hoverService.showInstantHover({
			content,
			// An SVG port is passed as a target list: the hover reads only its bounds and pointer events, which an SVG element has too.
			target: { targetElements: [port as HTMLElement] },
			position: { hoverPosition: isInlet ? HoverPosition.ABOVE : HoverPosition.BELOW },
			appearance: { showPointer: true, compact: true },
		});
	}

	/** The cords that end or start at this port, once each. */
	private _cordsOfPort(port: { box: number; side: 'in' | 'out'; name: string }): { from: number; to: number; name: string }[] {
		const found = new Map<string, { from: number; to: number; name: string }>();
		for (const cord of this._graph?.querySelectorAll('path[data-from]') ?? []) {
			const from = Number(cord.getAttribute('data-from'));
			const to = Number(cord.getAttribute('data-to'));
			const name = cord.getAttribute('data-name') ?? '';
			const atPort = port.side === 'out' ? from === port.box && name === port.name : to === port.box && (cord.getAttribute('data-to-port') ?? name) === port.name;
			if (atPort) {
				found.set(`${from}>${to} ${name}`, { from, to, name });
			}
		}
		return [...found.values()];
	}

	/** The menu of a port: Disconnect for each cord at it, and for all of them when there are several. */
	private _portActions(port: { box: number; side: 'in' | 'out'; name: string }): IAction[] {
		const cords = this._cordsOfPort(port);
		const labelOfBox = (id: number) => { const box = this._shownBox(id); return box ? labelOf(box) : ''; };
		const each = cords.map(cord => toAction({
			id: `opaqueGraph.disconnect.${cord.from}.${cord.to}.${cord.name}`,
			label: cords.length === 1 ? localize('opaqueGraph.portDisconnect', "Disconnect") : localize('opaqueGraph.portDisconnectFrom', "Disconnect {0}", labelOfBox(port.side === 'out' ? cord.to : cord.from)),
			run: () => this._disconnectAndDeselect([cord]),
		}));
		if (cords.length < 2) {
			return each;
		}
		return [...each, new Separator(), toAction({ id: 'opaqueGraph.disconnectAll', label: localize('opaqueGraph.disconnectAll', "Disconnect All"), run: () => this._disconnectAndDeselect(cords) })];
	}

	private _disconnectAndDeselect(cords: readonly { to: number; name: string }[]): void {
		this._disconnect(cords);
		this._selection = undefined;
		this._paintSelection();
	}

	/** A click on a port selects it and lights its cords; with an outlet selected, a click on another box's inlet connects them. */
	private _onPortClick(port: Element): void {
		const box = Number(port.getAttribute('data-box'));
		const side = port.getAttribute('data-side') === 'in' ? 'in' : 'out';
		const name = port.getAttribute('data-name') ?? '';
		const armed = this._selection;
		if (armed?.kind === 'port' && armed.side === 'out' && side === 'in' && armed.box !== box) {
			this._connectOutlet(armed.box, armed.name, box, name);
			this._selection = undefined;
		} else if (armed?.kind === 'port' && armed.box === box && armed.side === side && armed.name === name) {
			this._selection = undefined;
		} else {
			this._selection = { kind: 'port', box, side, name };
		}
		this._paintSelection();
	}

	private _onClick(event: MouseEvent): void {
		if (this._suppressClick) {
			this._suppressClick = false;
			return;
		}
		const target = event.target;
		if (!(target instanceof Element)) {
			return;
		}
		// The Delete and Backspace keys act on the selection only while the graph itself has the focus.
		if (!target.closest('.new-box')) {
			this._root?.focus();
		}
		const stub = target.closest('g.stub[data-stub]');
		const port = target.closest('circle[data-side]') ?? (stub ? this._portOfStub(stub) : undefined);
		if (port) {
			this._onPortClick(port);
			return;
		}
		const cord = target.closest('[data-from]');
		const box = target.closest('g.box[data-id]');
		if (cord) {
			this._selection = {
				kind: 'cord',
				from: Number(cord.getAttribute('data-from')),
				to: Number(cord.getAttribute('data-to')),
				name: cord.getAttribute('data-name') ?? '',
			};
		} else if (box) {
			this._selection = { kind: 'box', id: Number(box.getAttribute('data-id')) };
		} else {
			this._selection = undefined;
		}
		this._paintSelection();
	}

	/** Right-click on a box: the box's menu. Anywhere else on the graph: the menu that adds a code box there. */
	private _onContextMenu(event: MouseEvent): void {
		const target = event.target;
		// The code editor of a new box keeps its own menu.
		if (!(target instanceof Element) || target.closest('.new-box')) {
			return;
		}
		event.preventDefault();
		const anchor = { x: event.clientX, y: event.clientY };
		const stub = target.closest('g.stub[data-stub]');
		const port = target.closest('circle[data-side]') ?? (stub ? this._portOfStub(stub) : undefined);
		if (port && !this._isReadOnlyGraph()) {
			const selected = { box: Number(port.getAttribute('data-box')), side: port.getAttribute('data-side') === 'in' ? 'in' as const : 'out' as const, name: port.getAttribute('data-name') ?? '' };
			this._selection = { kind: 'port', ...selected };
			this._paintSelection();
			if (this._cordsOfPort(selected).length > 0) {
				this._contextMenuService.showContextMenu({ getAnchor: () => anchor, getActions: () => this._portActions(selected) });
			}
			return;
		}
		const cord = target.closest('[data-from]');
		if (cord) {
			const from = Number(cord.getAttribute('data-from'));
			const to = Number(cord.getAttribute('data-to'));
			const name = cord.getAttribute('data-name') ?? '';
			this._selection = { kind: 'cord', from, to, name };
			this._paintSelection();
			this._contextMenuService.showContextMenu({ getAnchor: () => anchor, getActions: () => this._cordActions(from, to, name) });
			return;
		}
		const box = target.closest('g.box[data-id]');
		if (box) {
			const id = Number(box.getAttribute('data-id'));
			this._selection = { kind: 'box', id };
			this._paintSelection();
			this._contextMenuService.showContextMenu({ getAnchor: () => anchor, getActions: () => this._boxActions(id) });
			return;
		}
		const svg = this._graph?.querySelector('svg');
		if (!svg) {
			return;
		}
		const at = this._svgPoint(svg, event);
		const addHere = toAction({ id: 'opaqueGraph.addCodeBoxHere', label: localize('opaqueGraph.addCodeBoxHere', "Add Code Box Here"), run: () => void this.addCodeBox(at) });
		this._contextMenuService.showContextMenu({ getAnchor: () => anchor, getActions: () => [addHere] });
	}

	/** The menu of a cord: Disconnect, where the graph can be edited, and its colour. */
	private _cordActions(from: number, to: number, name: string): IAction[] {
		const colourNames: Record<CordColour, string> = {
			red: localize('opaqueGraph.colourRed', "Red"),
			orange: localize('opaqueGraph.colourOrange', "Orange"),
			yellow: localize('opaqueGraph.colourYellow', "Yellow"),
			green: localize('opaqueGraph.colourGreen', "Green"),
			blue: localize('opaqueGraph.colourBlue', "Blue"),
			purple: localize('opaqueGraph.colourPurple', "Purple"),
		};
		const colourActions = [
			toAction({ id: 'opaqueGraph.colourDefault', label: localize('opaqueGraph.colourDefault', "Default"), run: () => this._setCordColour(from, to, name, undefined) }),
			...CORD_COLOURS.map(colour => toAction({ id: `opaqueGraph.colour.${colour}`, label: colourNames[colour], run: () => this._setCordColour(from, to, name, colour) })),
		];
		const colourMenu = new SubmenuAction('opaqueGraph.colour', localize('opaqueGraph.colour', "Colour"), colourActions);
		if (this._isReadOnlyGraph()) {
			return [colourMenu];
		}
		const disconnect = toAction({
			id: 'opaqueGraph.contextDisconnect',
			label: localize('opaqueGraph.contextDisconnect', "Disconnect"),
			run: () => {
				this._deleteCord(to, name);
				this._selection = undefined;
				this._paintSelection();
			},
		});
		return [disconnect, new Separator(), colourMenu];
	}

	/** The colours of the shown graph's cords, by `from>to name` with the boxes' ids. */
	private _shownCordColours(): Map<string, CordColour> {
		const shown = this._shownGraph();
		const saved = shown ? parseCordColours(this._storageService.get(this._colourStorageKey, StorageScope.WORKSPACE))[shown.key] : undefined;
		const colours = new Map<string, CordColour>();
		if (!shown || !saved || Object.keys(saved).length === 0) {
			return colours;
		}
		const keys = new Map(shown.graph.boxes.map(box => [box.id, boxKey(box, shown.graph.boxes)]));
		for (const cord of shown.graph.cords) {
			const colour = saved[cordKey(keys.get(cord.from) ?? '', keys.get(cord.to) ?? '', cord.name)];
			if (colour) {
				colours.set(`${cord.from}>${cord.to} ${cord.name}`, colour);
			}
		}
		return colours;
	}

	/** Gives the cord a colour, or the default one when `colour` is undefined; the colour is kept for this workspace. */
	private _setCordColour(from: number, to: number, name: string, colour: CordColour | undefined): void {
		const shown = this._shownGraph();
		const fromBox = shown?.graph.boxes.find(box => box.id === from);
		const toBox = shown?.graph.boxes.find(box => box.id === to);
		if (!shown || !fromBox || !toBox) {
			return;
		}
		const all = parseCordColours(this._storageService.get(this._colourStorageKey, StorageScope.WORKSPACE));
		all[shown.key] = withCordColour(all[shown.key] ?? {}, cordKey(boxKey(fromBox, shown.graph.boxes), boxKey(toBox, shown.graph.boxes), name), colour);
		this._storageService.store(this._colourStorageKey, JSON.stringify(all), StorageScope.WORKSPACE, StorageTarget.MACHINE);
		this._paintCords();
	}

	/** The menu of a box. The parameters box (id 0) has only Edit Code: it cannot be opened or deleted. */
	private _boxActions(id: number): IAction[] {
		const editCode = toAction({ id: 'opaqueGraph.editCode', label: localize('opaqueGraph.editCode', "Edit Code"), run: () => void this.editBoxCode(id) });
		if (id === 0) {
			return [editCode];
		}
		return [
			editCode,
			toAction({ id: 'opaqueGraph.open', label: localize('opaqueGraph.open', "Open"), run: () => void this._open(id, false) }),
			new Separator(),
			toAction({ id: 'opaqueGraph.contextSetPorts', label: localize('opaqueGraph.contextSetPorts', "Set Ports"), run: () => void this.setPorts() }),
			toAction({
				id: 'opaqueGraph.contextDelete',
				label: localize('opaqueGraph.contextDelete', "Delete"),
				run: () => {
					this._deleteBox(id);
					this._selection = undefined;
					this._paintSelection();
				},
			}),
		];
	}

	/** Edit Code: opens the lines of the box's whole statement in a code editor inside the box. */
	private async editBoxCode(id: number): Promise<void> {
		const box = this._shownBox(id);
		const textModel = this._textModel;
		const model = textModel?.textEditorModel;
		const input = this.input;
		if (!box || !textModel || !model || !(input instanceof GraphEditorInput) || textModel.isReadonly() || this._isReadOnlyGraph()) {
			return;
		}
		const version = model.getVersionId();
		const source = model.getValue();
		const range = await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => {
			const found = statementOfBox(source, root, table, box);
			return found ? { start: found.node.startIndex, end: found.node.endIndex } : { start: box.start, end: box.end };
		}) ?? { start: box.start, end: box.end };
		const shown = this._shownGraph();
		if (model.getVersionId() !== version || !shown) {
			return;
		}
		const place = this._layoutShownGraph(shown.graph, shown.key).places.get(id);
		const end = model.getPositionAt(range.end);
		this._openCodeBoxEditor(model, {
			firstLine: model.getPositionAt(range.start).lineNumber,
			lastLine: end.lineNumber,
			position: end,
			origin: place && { x: place.x, y: place.y },
			width: Math.max(place?.width ?? 0, NEW_BOX_WIDTH),
			maxLines: EDIT_BOX_MAX_LINES,
		});
	}

	private _onDoubleClick(event: MouseEvent): void {
		const target = event.target;
		if (!(target instanceof Element) || target.closest('circle[data-side], path.cord, .new-box, .title, .zoom-controls')) {
			return;
		}
		// A box drawn closed opens, as its marker promises, also when it is drawn inside another box.
		const closed = target.closest('g.box[data-opens]');
		if (closed) {
			this._openBranches(parseOpenSteps(closed.getAttribute('data-opens') ?? ''));
			return;
		}
		const box = target.closest('g.box[data-id]');
		if (box && this._isReadOnlyGraph()) {
			void this._open(Number(box.getAttribute('data-id')), false); // nothing to edit: open the box instead
			return;
		}
		if (box) {
			void this.editBoxCode(Number(box.getAttribute('data-id')));
			return;
		}
		const svg = this._graph?.querySelector('svg');
		if (svg) {
			void this.addCodeBox(this._svgPoint(svg, event));
		}
	}

	private _onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			if (this._boxDrag) {
				this._cancelBoxDrag(true);
				return;
			}
			this._cancelDrag();
			this._selection = undefined;
			this._paintSelection();
			return;
		}
		const isRootFocused = getWindow(this._root).document.activeElement === this._root;
		const isPlainKey = !event.ctrlKey && !event.altKey && !event.metaKey && isRootFocused;
		const key = event.key.toLowerCase();
		if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && isRootFocused && this._selection?.kind === 'box') {
			event.preventDefault();
			void this._open(this._selection.id, event.altKey);
			return;
		}
		if (event.key === 'ArrowDown' && event.altKey && !event.ctrlKey && !event.metaKey && isRootFocused && this._selection?.kind === 'box') {
			event.preventDefault();
			void this._open(this._selection.id, false);
			return;
		}
		if (isPlainKey && (key === '=' || key === '+')) {
			event.preventDefault();
			this._zoomTo(this._zoom * ZOOM_STEP);
			return;
		}
		if (isPlainKey && key === '-') {
			event.preventDefault();
			this._zoomTo(this._zoom / ZOOM_STEP);
			return;
		}
		if (isPlainKey && key === '0') {
			event.preventDefault();
			this._fit();
			return;
		}
		if (isPlainKey && key === 'n') {
			event.preventDefault();
			void this.addCodeBox();
			return;
		}
		if (isPlainKey && key === 'p') {
			event.preventDefault();
			void this.setPorts();
			return;
		}
		const selection = this._selection;
		// Keys typed in a code box's editor bubble up here: they must not delete the selected box.
		if ((event.key !== 'Delete' && event.key !== 'Backspace') || !selection || !isRootFocused) {
			return;
		}
		event.preventDefault();
		if (selection.kind === 'port') {
			this._disconnect(this._cordsOfPort(selection));
		} else if (selection.kind === 'cord') {
			this._deleteCord(selection.to, selection.name);
		} else if (selection.id !== 0) {
			this._deleteBox(selection.id);
		} else {
			return;
		}
		this._selection = undefined;
		this._paintSelection();
	}

	/** The box with this id in the shown graph, while the graph still matches the text. */
	private _shownBox(id: number): Box | undefined {
		const state = this._state;
		if (!state || state.version !== this._version()) {
			return undefined;
		}
		return this._shownGraph()?.graph.boxes.find(box => box.id === id);
	}

	/** The box a new box at `at` follows: the box whose bottom edge is nearest above the point, ties to the nearer one sideways; else the parameters box. */
	private _anchorAt(graph: Graph, graphKey: string, at: { x: number; y: number }): Box | undefined {
		const places = this._layoutShownGraph(graph, graphKey).places;
		let above: { box: Box; bottom: number; sideways: number } | undefined;
		for (const box of graph.boxes) {
			const place = places.get(box.id);
			if (!place) {
				continue;
			}
			const bottom = place.y + place.height;
			if (bottom >= at.y) {
				continue;
			}
			const sideways = Math.max(place.x - at.x, 0, at.x - (place.x + place.width));
			if (!above || bottom > above.bottom || (bottom === above.bottom && sideways < above.sideways)) {
				above = { box, bottom, sideways };
			}
		}
		return above?.box ?? graph.boxes.find(box => box.id === 0);
	}

	/** Inserts an empty line and opens a code editor for it inside the graph. With `at`, the new box follows the box above that point and stays there. */
	async addCodeBox(at?: { x: number; y: number }, drop?: { box: number; value: string; inlet?: boolean }): Promise<void> {
		const state = this._state;
		const textModel = this._textModel;
		const model = textModel?.textEditorModel;
		const input = this.input;
		if (!state || !textModel || !model || !(input instanceof GraphEditorInput)) {
			return;
		}
		if (state.version !== model.getVersionId() || textModel.isReadonly() || this._isReadOnlyGraph()) {
			return;
		}
		const shownState = this._shownGraph();
		if (!shownState) {
			return;
		}
		const { graph: shown, key: graphKey } = shownState;
		const selection = this._selection;
		const selected = selection?.kind === 'box' ? shown.boxes.find(box => box.id === selection.id) : undefined;
		const anchor = at ? this._anchorAt(shown, graphKey, at) : selected ?? defaultAnchor(shown.boxes);
		if (!anchor) {
			return;
		}
		// A line that uses a dropped cord's value goes after the box that makes it, never above it.
		const after = !drop ? anchor : drop.inlet ? notBelowTarget(shown.boxes, anchor, drop.box) : notAboveSource(shown.boxes, anchor, drop.box);
		const form = drop?.inlet ? assignmentForm(model.getLanguageId()) : undefined;
		if (drop?.inlet && !form) {
			this._notificationService.info(localize('opaqueGraph.noFormForInlet', "Opaque does not know how to write a new value in this language. Write the line in the code."));
			return;
		}
		const source = model.getValue();
		const insertion = await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => insertLine(source, root, table, after, shown.boxes[1], freeValueName(this._identifierNames(root, table))));
		if (!insertion) {
			this._notificationService.info(localize('opaqueGraph.noLine', "There is no place to add a line here."));
			return;
		}
		const applied = await this._edit(() => [insertion.edit]);
		if (!applied) {
			return;
		}
		const position = model.getPositionAt(insertion.cursor);
		const insertedLine = insertedLineText(insertion.edit, insertion.cursor);
		const place = this._layoutShownGraph(shown, graphKey).places.get(after.id);
		const origin = at ?? (place && { x: place.x, y: place.y + place.height + NEW_BOX_GAP_BELOW });
		const openBox = (cursor: Position): void => this._openCodeBoxEditor(model, {
			firstLine: position.lineNumber,
			lastLine: position.lineNumber,
			position: cursor,
			origin,
			width: NEW_BOX_WIDTH,
			maxLines: NEW_BOX_MAX_LINES,
			newLine: { insertedLine, name: insertion.name, at },
		});
		if (drop) {
			await this._chooseForDrop(model, position, insertedLine, labelOf(after), drop.value, form, at, openBox);
			return;
		}
		openBox(position);
	}

	/**
	 * Asks what the new line should be after a cord was dropped on empty space: a code box that starts with the value,
	 * or a call of a function with the value. The list opens at once with the names Tree-sitter reads; the language's
	 * own completion items join it when they arrive. Leaving it removes the empty line again.
	 */
	private async _chooseForDrop(model: ITextModel, position: Position, insertedLine: string, afterLabel: string, value: string, form: string | undefined, at: { x: number; y: number } | undefined, openBox: (cursor: Position) => void): Promise<void> {
		const input = this.input;
		if (!(input instanceof GraphEditorInput)) {
			return;
		}
		const source = model.getValue();
		const originalLineCount = model.getLineCount();
		const codeBox: IQuickPickItem = { label: localize('opaqueGraph.dropCodeBox', "Code Box Here"), description: form ? localize('opaqueGraph.dropCodeBoxInlet', "starts with {0}", assignmentText(form, value, '').text) : localize('opaqueGraph.dropCodeBoxValue', "starts with {0}", value) };
		const functionItem = (name: string, description: string): IQuickPickItem => ({ label: name, description });
		const found = await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => ({ names: callableNames(root, table), style: callStyle(table) }));
		const callables = found?.names ?? [];
		const style = found?.style ?? 'brackets';
		const items: IQuickPickItem[] = [codeBox, ...callables.map(callable => functionItem(callable.name, callable.from === 'file' ? localize('opaqueGraph.dropInFile', "in this file") : localize('opaqueGraph.dropImported', "imported")))];

		const picker = this._quickInputService.createQuickPick<IQuickPickItem>();
		const cancel = new CancellationTokenSource();
		let accepted = false;
		let ghost: Element | undefined;
		picker.title = localize('opaqueGraph.dropTitle', "New line after {0}", afterLabel);
		picker.placeholder = form ? localize('opaqueGraph.dropPlaceholderInlet', "Code box, or a function that makes {0}", value) : localize('opaqueGraph.dropPlaceholder', "Code box, or a function to call with {0}", value);
		picker.items = items;
		picker.busy = true;
		picker.onDidAccept(() => {
			const picked = picker.selectedItems[0];
			accepted = true;
			picker.hide();
			if (!picked) {
				return;
			}
			if (form) {
				// A line that makes the value of an inlet: `name = ` for a code box, `name = fn()` for a function, with the cursor inside the parentheses.
				const line = assignmentText(form, value, picked === codeBox ? '' : callLine(picked.label, '', '', style));
				model.applyEdits([{ range: Range.fromPositions(position), text: line.text }]);
				openBox(new Position(position.lineNumber, position.column + line.valueAt + (picked === codeBox ? 0 : picked.label.length + 1)));
			} else if (picked === codeBox) {
				model.applyEdits([{ range: Range.fromPositions(position), text: value }]);
				openBox(new Position(position.lineNumber, position.column + value.length));
			} else {
				const neighbour = position.lineNumber > 1 ? model.getLineContent(position.lineNumber - 1) : '';
				model.applyEdits([{ range: Range.fromPositions(position), text: callLine(picked.label, value, neighbour, style) }]);
			}
		});
		picker.onDidHide(() => {
			cancel.cancel();
			ghost?.remove();
			picker.dispose();
			if (!accepted) {
				this._trimEmptyLine(model, position.lineNumber, originalLineCount, insertedLine);
			}
			this._root?.focus();
		});
		picker.show();
		const drawing = this._graph?.firstElementChild;
		ghost = at && drawing instanceof SVGElement ? drawing.appendChild(svgElement({ tag: 'rect', attributes: { class: 'ghost-box', x: String(at.x), y: String(at.y), width: String(NEW_BOX_WIDTH), height: '22' } })) : undefined;

		const known = new Set(items.map(item => item.label));
		const completions = await provideSuggestionItems(this._languageFeaturesService.completionProvider, model, position, CompletionOptions.default, { triggerKind: CompletionTriggerKind.Invoke }, cancel.token).catch(() => undefined);
		if (completions) {
			const more: IQuickPickItem[] = [];
			for (const { completion } of completions.items) {
				const name = typeof completion.label === 'string' ? completion.label : completion.label.label;
				if ((completion.kind === CompletionItemKind.Function || completion.kind === CompletionItemKind.Method) && !known.has(name)) {
					known.add(name);
					more.push(functionItem(name, localize('opaqueGraph.dropFromLanguage', "from the language")));
				}
			}
			completions.disposable.dispose();
			if (!cancel.token.isCancellationRequested) {
				picker.items = [...items, ...more];
			}
		}
		if (!cancel.token.isCancellationRequested) {
			picker.busy = false;
		}
	}

	/** Writes, replaces or removes the port comment above the selected box. */
	async setPorts(): Promise<void> {
		const selection = this._selection;
		const box = selection?.kind === 'box' ? this._shownBox(selection.id) : undefined;
		if (!box || box.id === 0 || box.kind || this._isReadOnlyGraph()) {
			return;
		}
		const model = this._textModel?.textEditorModel;
		if (!model) {
			return;
		}
		const token = this._languageConfigurationService.getLanguageConfiguration(model.getLanguageId()).comments?.lineCommentToken;
		if (!token) {
			this._notificationService.info(localize('opaqueGraph.noLineComments', "{0} has no line comments; ports cannot be kept in the code.", model.getLanguageId()));
			return;
		}
		// Start from the port line already above the box (it keeps types), else from the automatic reading.
		const source = model.getValue();
		const input = this.input;
		const boxes = this._shownGraph()?.graph.boxes ?? [];
		const allowed = input instanceof GraphEditorInput && await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => canHavePortLine(source, root, table, box, boxes));
		if (!allowed) {
			this._notificationService.info(localize('opaqueGraph.portsNeedOwnLine', "Ports go in a comment above the line, so the line must hold only this box."));
			return;
		}
		const existing = portLineAbove(source, box, token)?.line;
		const current: PortLine = existing ?? { inlets: box.inlets.map(name => ({ name })), outlets: box.outlets.map(name => ({ name })) };
		const value = formatPortLine(current).slice('opaque '.length);
		const text = await this._quickInputService.input({
			value,
			prompt: localize('opaqueGraph.setPortsPrompt', "Ports of this box, e.g. in(a: number, b) out(c). Empty removes the line."),
			validateInput: async value => value.trim().length > 0 ? portInputProblem(value) : undefined,
		});
		// The line is written only when the user overrides: unchanged text, or clearing a box with no line, changes nothing.
		if (text === undefined || text.trim() === value || (text.trim().length === 0 && !existing)) {
			return;
		}
		const typed = text.trim().length === 0 ? undefined : parsePortInput(text);
		if (typed?.error) {
			return;
		}
		await this._edit((_root, _table, currentSource) => [setPortLine(currentSource, box, typed?.line, token)]);
	}

	private _connect(to: number, name: string, inlet: string | undefined): void {
		const box = this._shownBox(to);
		if (!box || this._isReadOnlyGraph()) {
			return;
		}
		if (inlet !== undefined) {
			// The inlet's old cord goes with the rename, so the new cord replaces it in one edit.
			this._edit((root, table) => renameInlet(root, table, box, inlet, name));
			return;
		}
		this._edit((root, table) => addArgument(root, table, box, name), localize('opaqueGraph.noCall', "{0} has no call to pass {1} to.", labelOf(box), name));
	}

	/** The text of every identifier in the tree, so a new value name is free of them. */
	private _identifierNames(root: TreeNode, table: LanguageTable): string[] {
		return collectIdentifiers(root, table).map(node => node.text);
	}

	/**
	 * A cord dragged from an empty outlet: asks for a name for the box's value, then writes the assignment
	 * and the connection as one edit (D24).
	 */
	private async _nameValueAndConnect(from: number, to: number, inlet: string | undefined): Promise<void> {
		const sender = this._shownBox(from);
		const receiver = this._shownBox(to);
		const model = this._textModel?.textEditorModel;
		const state = this._state;
		if (!sender || !receiver || !model || !state || this._isReadOnlyGraph()) {
			return;
		}
		const shown = this._shownGraph();
		if (!shown) {
			return;
		}
		const source = model.getValue();
		const input = this.input;
		if (!(input instanceof GraphEditorInput)) {
			return;
		}
		// Every identifier of the file counts: a name in a nested block or outside the function must not be taken again.
		const fileNames = await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => this._identifierNames(root, table)) ?? [];
		const shownNames = shown.graph.boxes.flatMap(box => [...box.inlets, ...box.outlets]);
		const usedNames = [...fileNames, ...shownNames];
		const name = await this._quickInputService.input({
			value: freeValueName(usedNames),
			prompt: localize('opaqueGraph.nameValuePrompt', "Name for the value of {0}", sender.label),
			validateInput: async value => IDENTIFIER.test(value.trim()) ? undefined : localize('opaqueGraph.nameValueInvalid', "A name is letters, digits, _ and $, not starting with a digit."),
		});
		if (!name) {
			return;
		}
		const form = assignmentForm(model.getLanguageId());
		const refusal = localize('opaqueGraph.cannotNameValue', "Opaque cannot name the value of {0} here. Write the assignment in the code.", labelOf(sender));
		await this._edit((root, table, source) => {
			const naming = nameValue(source, root, table, sender, name.trim(), form);
			const connecting = inlet !== undefined ? renameInlet(root, table, receiver, inlet, name.trim()) : addArgument(root, table, receiver, name.trim());
			if (!naming || !connecting) {
				return undefined;
			}
			return [naming, ...connecting];
		}, refusal);
	}

	/** Deleting a cord removes the argument it feeds (D25). */
	private _deleteCord(to: number, name: string): void {
		this._disconnect([{ to, name }]);
	}

	/** Removes the arguments that these cords feed, in one edit. A cord that is part of an expression cannot go: the notice offers Edit Code on its box. */
	private _disconnect(cords: readonly { to: number; name: string }[]): void {
		const unique = [...new Map(cords.map(cord => [`${cord.to} ${cord.name}`, cord])).values()];
		const boxes = unique.map(cord => this._shownBox(cord.to));
		if (this._isReadOnlyGraph() || boxes.length === 0 || boxes.some(box => !box)) {
			return;
		}
		let failed = 0;
		this._edit((root, table) => {
			const edits: TextEdit[] = [];
			for (const [index, cord] of unique.entries()) {
				const removal = boxes[index] ? removeArgument(root, table, boxes[index], cord.name) : undefined;
				if (!removal) {
					failed = index;
					return undefined;
				}
				edits.push(...removal);
			}
			return edits;
		}, () => {
			const box = boxes[failed];
			return { message: localize('opaqueGraph.argumentInExpression', "{0} is used inside an expression in {1}. Change it in the code.", unique[failed].name, box ? labelOf(box) : ''), box };
		});
	}

	private _deleteBox(id: number): void {
		const box = this._shownBox(id);
		if (box && !this._isReadOnlyGraph()) {
			this._edit((root, table, source) => deleteBox(source, root, table, box), () => ({ message: localize('opaqueGraph.boxInCall', "{0} is inside another call. Change it in the code.", labelOf(box)), box }));
		}
	}

	/**
	 * Applies the edits that `make` finds on a fresh tree of the text, as one undo stop.
	 * Shows `refusal`, when given, when `make` finds none, and does nothing when the text changed since the graph was read.
	 */
	private async _edit(make: (root: TreeNode, table: LanguageTable, source: string) => TextEdit[] | undefined, refusal?: string | (() => { message: string; box?: Box })): Promise<boolean> {
		const textModel = this._textModel;
		const version = this._state?.version;
		const model = textModel?.textEditorModel;
		const input = this.input;
		if (!textModel || !model || model.getVersionId() !== version || !(input instanceof GraphEditorInput) || textModel.isReadonly()) {
			return false;
		}
		const source = model.getValue();
		const result = await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => ({ edits: make(root, table, source) }));
		if (!result || model.getVersionId() !== version) {
			return false;
		}
		if (!result.edits) {
			if (refusal) {
				const { message, box } = typeof refusal === 'string' ? { message: refusal, box: undefined } : refusal();
				const editCode = box ? [toAction({ id: 'opaqueGraph.refusalEditCode', label: localize('opaqueGraph.editCode', "Edit Code"), run: () => void this.editBoxCode(box.id) })] : [];
				this._notificationService.notify({ severity: Severity.Info, message, actions: { primary: editCode } });
			}
			return false;
		}
		if (result.edits.length === 0) {
			return false;
		}
		applyTextEdits(model, result.edits);
		return true;
	}

	/** Shows a code editor for the lines of a code box; it closes on Escape, Ctrl+Enter or when it loses focus. */
	private _openCodeBoxEditor(model: ITextModel, options: CodeBoxOptions): void {
		if (!this._graph) {
			return;
		}
		this._newBox.clear();

		const container = append(this._graph, $('.new-box'));
		container.style.width = `${options.width}px`;
		if (options.origin) {
			// The origin is in drawing coordinates; the box itself stays at real size.
			container.style.left = `${options.origin.x * this._zoom}px`;
			container.style.top = `${options.origin.y * this._zoom}px`;
		}

		const editor = this._instantiationService.createInstance(CodeEditorWidget, container, newBoxEditorOptions(this._configurationService), { isSimpleWidget: false });
		const box = new NewBoxEditor();
		box.store.add(editor);
		box.store.add(toDisposable(() => container.remove()));
		editor.setModel(model);

		// The decoration moves with the text, so the first line is found again even when lines above it change.
		const lineMark = editor.createDecorationsCollection([{ range: new Range(options.firstLine, 1, options.firstLine, 1), options: { description: 'opaque-new-box-line' } }]);
		const originalLineCount = model.getLineCount();
		const visibleLines = options.lastLine - options.firstLine + 1;
		// The box's lines grow and shrink with the lines the user adds or removes.
		const showOnlyCodeLines = () => this._showOnlyCodeLines(editor, box, container, model, lineMark.getRange(0)?.startLineNumber ?? options.firstLine, Math.max(1, visibleLines + model.getLineCount() - originalLineCount), options.width, options.maxLines);
		const newLine = options.newLine;

		this._newBox.value = box;
		showOnlyCodeLines();
		editor.setPosition(options.position);
		// A new binding opens with its name selected; Tab then moves to where its value goes, which moves as the name is typed.
		const valueMark = newLine?.name ? editor.createDecorationsCollection([{ range: Range.fromPositions(options.position), options: { description: 'opaque-new-box-value', stickiness: TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges } }]) : undefined;
		let tabbedToValue = false;
		if (newLine?.name) {
			editor.setSelection(Range.fromPositions(model.getPositionAt(newLine.name.start), model.getPositionAt(newLine.name.end)));
		}
		editor.revealPositionInCenterIfOutsideViewport(options.position);
		editor.focus();
		box.store.add(editor.onDidChangeModelContent(showOnlyCodeLines));

		let closing = false;
		const close = () => {
			if (closing) {
				return;
			}
			closing = true;
			const currentLine = lineMark.getRange(0)?.startLineNumber;
			this._newBox.clear();
			if (newLine && currentLine !== undefined) {
				const linesBefore = model.getLineCount();
				this._trimEmptyLine(model, currentLine, originalLineCount, newLine.insertedLine);
				// A removed empty line changes the count; then there is no box to keep.
				if (newLine.at && model.getLineCount() === linesBefore) {
					this._newBoxPlace = { offset: model.getOffsetAt({ lineNumber: currentLine, column: 1 }), at: newLine.at };
					this._readScheduler.schedule();
				}
			}
		};
		box.store.add(editor.onDidBlurEditorText(close));
		box.store.add(editor.onKeyDown(event => {
			const isEscape = event.keyCode === KeyCode.Escape;
			const isCtrlEnter = (event.ctrlKey || event.metaKey) && event.keyCode === KeyCode.Enter;
			const isPlainTab = event.keyCode === KeyCode.Tab && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;
			const valuePosition = valueMark?.getRange(0)?.getStartPosition();
			if (isPlainTab && valuePosition && !tabbedToValue) {
				event.preventDefault();
				event.stopPropagation();
				tabbedToValue = true;
				editor.setPosition(valuePosition);
				return;
			}
			if (isEscape || isCtrlEnter) {
				event.preventDefault();
				event.stopPropagation();
				close();
				// The editor held the focus; without this the N and P keys of the graph stop working.
				this._root?.focus();
			}
		}));
	}

	/** Hides every line of the file but the box's `lineCount` lines from `firstLine`, and sizes the editor to at most `maxLines` of them; it scrolls beyond that. */
	private _showOnlyCodeLines(editor: CodeEditorWidget, box: NewBoxEditor, container: HTMLElement, model: ITextModel, firstLine: number, lineCount: number, width: number, maxLines: number): void {
		const endLine = Math.min(model.getLineCount(), firstLine + lineCount - 1);
		const ranges: Range[] = [];
		if (firstLine > 1) {
			ranges.push(new Range(1, 1, firstLine - 1, 1));
		}
		if (endLine < model.getLineCount()) {
			ranges.push(new Range(endLine + 1, 1, model.getLineCount(), model.getLineMaxColumn(model.getLineCount())));
		}
		editor.setHiddenAreas(ranges, this);
		const visibleLines = Math.min(endLine - firstLine + 1, maxLines);
		const lineHeight = editor.getOption(EditorOption.lineHeight);
		const height = Math.max(NEW_BOX_MIN_HEIGHT, visibleLines * lineHeight);
		if (height !== box.height) {
			box.height = height;
			container.style.height = `${height}px`;
			editor.layout(new Dimension(width, height));
		}
	}

	/** Removes the new line again when the user left it empty or untouched, and no line was lost since. */
	private _trimEmptyLine(model: ITextModel, lineNumber: number, originalLineCount: number, insertedLine: string): void {
		const textModel = this._textModel;
		if (!textModel || textModel.textEditorModel !== model || textModel.isReadonly()) {
			return;
		}
		if (lineNumber > model.getLineCount() || model.getLineCount() < originalLineCount) {
			return;
		}
		const content = model.getLineContent(lineNumber);
		const isEmpty = content.trim().length === 0;
		const isUntouched = content === insertedLine;
		// Closing brackets already after the new binding on its line (Clarity's `))`) stay when the line goes.
		const trailingClosers = !isUntouched && content.startsWith(insertedLine) && /^[ \t]*[)\]}]*[ \t]*$/.test(content.slice(insertedLine.length));
		if (!isEmpty && !isUntouched && !trailingClosers) {
			return;
		}
		if (isUntouched || isEmpty) {
			applyTextEdits(model, [removeLine(model.getValue(), lineNumber)]);
			return;
		}
		const lineStart = model.getOffsetAt({ lineNumber, column: 1 });
		const breakLength = lineNumber > 1 ? model.getEOL().length : 0;
		applyTextEdits(model, [{ start: lineStart - breakLength, end: lineStart + insertedLine.length, text: '' }]);
	}

	/** Shows the inside of the box that `steps` leads to: a box of the shown graph, then a box in that step's branch, and so on. */
	private _openBranches(steps: readonly OpenStep[]): void {
		const state = this._state;
		if (!state) {
			return;
		}
		const place = this._placeOfBox(steps[0].id);
		state.path = [...state.path, ...steps];
		this._selection = undefined; // the ids of the other graph mean other boxes
		this._draw();
		this._fit(FIT_ZOOM);
		this._animateDrawing('opx-graph-open', place);
	}

	/**
	 * Opens the box. A box with branches opens in place. Otherwise by level: a repository file box shows that file's graph;
	 * a file graph's function box shows the function, its import box the imported file; a function graph's call shows its callee's graph, anything else its code.
	 * With `reveal`, the code (the text editor for a repository file box).
	 */
	private async _open(id: number, reveal: boolean): Promise<void> {
		const box = this._shownBox(id);
		const input = this.input;
		const state = this._state;
		if (!box || !state || !(input instanceof GraphEditorInput)) {
			return;
		}
		if (!reveal && box.branches?.length) {
			this._openBranches([{ id: box.id, branch: 0 }]);
			return;
		}
		if (input.level === 'repository') {
			if (box.file && reveal) {
				await this._editorService.openEditor({ resource: joinPath(input.resource, box.file) });
			} else if (box.file) {
				await this._replaceInput('file', joinPath(input.resource, box.file));
			}
			return;
		}
		const model = this._textModel?.textEditorModel;
		if (!model) {
			return;
		}
		if (input.level === 'file') {
			await this._openFromFileGraph(input, model, box, reveal);
			return;
		}
		if (reveal || !await this._openCallee(model, box)) {
			await this._showCode(model, box);
		}
	}

	/** Opens a box of a file graph: a function box shows the function's graph, an import box the imported file's graph. */
	private async _openFromFileGraph(input: GraphEditorInput, model: ITextModel, box: Box, reveal: boolean): Promise<void> {
		if (reveal) {
			await this._showCode(model, box);
		} else if (box.kind === 'function') {
			// The function graph reads the selection's start as the offset of the function to show.
			const start = model.getPositionAt(box.start);
			await this._replaceInput('function', input.resource, { selection: Range.fromPositions(start) });
		} else if (box.file) {
			const workspaceFolder = this._workspaceContextService.getWorkspaceFolder(input.resource);
			if (workspaceFolder) {
				await this._replaceInput('file', joinPath(workspaceFolder.uri, box.file));
			}
		}
	}

	/** Where the box with this id sits in the graph shown now. */
	private _placeOfBox(id: number): Place | undefined {
		const shown = this._shownGraph();
		return shown && this._layoutShownGraph(shown.graph, shown.key).places.get(id);
	}

	/** Plays the CSS animation `animation` on the drawing, growing from the centre of `place` (a box's place in the graph the drawing replaced, at zoom 1). */
	private _animateDrawing(animation: 'opx-graph-open' | 'opx-graph-close', place: Place | undefined): void {
		const svg = this._graph?.querySelector('svg');
		if (!svg || !place) {
			return;
		}
		svg.style.transformOrigin = `${(place.x + place.width / 2) * this._zoom}px ${(place.y + place.height / 2) * this._zoom}px`;
		svg.classList.add(animation);
		this._animationEnd.value = addDisposableListener(svg, EventType.ANIMATION_END, () => {
			svg.classList.remove(animation);
			this._animationEnd.clear();
		});
	}

	/** Shows the box's code in a text editor beside the graph. */
	private async _showCode(model: ITextModel, box: Box): Promise<void> {
		await this._editorService.openEditor({
			resource: model.uri,
			options: {
				override: DEFAULT_EDITOR_ASSOCIATION.id,
				selection: Range.fromPositions(model.getPositionAt(box.start), model.getPositionAt(box.end)),
			},
		}, SIDE_GROUP);
	}

	/** Whether a function graph can be drawn at the definition: a declaration without a body, as in a `.d.ts` file or a header, has none. */
	private async _hasFunctionGraph(resource: URI, range: IRange): Promise<boolean> {
		const reference = await this._textModelService.createModelReference(resource);
		try {
			const model = reference.object.textEditorModel;
			const offset = model.getOffsetAt({ lineNumber: range.startLineNumber, column: range.startColumn });
			return !!await this._graphLanguageService.readGraph(model.getValue(), model.getLanguageId(), basename(resource), offset);
		} catch {
			return false;
		} finally {
			reference.dispose();
		}
	}

	/** Opens the definition of the box's callee in the graph view; false when the callee has no definition or no body to draw. */
	private async _openCallee(model: ITextModel, box: Box): Promise<boolean> {
		const index = model.getValue().indexOf(box.label, box.start);
		if (index < 0 || index >= box.end) {
			return false;
		}
		const definitions = await getDefinitionsAtPosition(this._languageFeaturesService.definitionProvider, model, model.getPositionAt(index), false, CancellationToken.None);
		const target = definitions[0];
		if (!target || !await this._hasFunctionGraph(target.uri, target.range)) {
			return false;
		}
		// The graph reads the selection's start as the offset of the function to show.
		await this._editorService.openEditor({ resource: target.uri, options: { override: GraphEditorInput.EDITOR_ID, selection: target.range } });
		return true;
	}
}

/** The box's label for a message: without the `;` that ends a statement, since the message goes on after it. */
function labelOf(box: Box): string {
	return box.label.replace(/;\s*$/, '');
}

/** Options of the code editor for a new line: a plain editor with no gutter, minimap or line numbers. */
function newBoxEditorOptions(configurationService: IConfigurationService): ReturnType<typeof getSimpleEditorOptions> {
	const options = getSimpleEditorOptions(configurationService);
	options.lineNumbers = 'off';
	options.minimap = { enabled: false };
	options.scrollBeyondLastLine = false;
	options.folding = false;
	options.lineDecorationsWidth = 0;
	options.lineNumbersMinChars = 0;
	options.glyphMargin = false;
	options.overviewRulerLanes = 0;
	options.renderLineHighlight = 'none';
	options.wordWrap = 'on';
	return options;
}

/** The part of the inserted text that sits on the line of `cursor`, without its line break. */
function insertedLineText(edit: TextEdit, cursor: number): string {
	const at = cursor - edit.start;
	const lineStart = Math.max(edit.text.lastIndexOf('\n', at - 1), edit.text.lastIndexOf('\r', at - 1)) + 1;
	const lineEnd = edit.text.slice(at).search(/[\r\n]/);
	return edit.text.slice(lineStart, lineEnd < 0 ? edit.text.length : at + lineEnd);
}

/** Applies the edits as one undo step. */
function applyTextEdits(model: ITextModel, edits: readonly TextEdit[]): void {
	model.pushStackElement();
	model.pushEditOperations(null, edits.map(edit => EditOperation.replace(Range.fromPositions(model.getPositionAt(edit.start), model.getPositionAt(edit.end)), edit.text)), () => null);
	model.pushStackElement();
}

/** What is wrong with the ports the user typed, or undefined when they are fine. */
function portInputProblem(text: string): string | undefined {
	const input = parsePortInput(text);
	if (!input.error) {
		return undefined;
	}
	if (input.error === 'name') {
		return localize('opaqueGraph.portNameInvalid', "'{0}' is not a name: use letters, digits, _ and $, not starting with a digit.", input.name);
	}
	return localize('opaqueGraph.setPortsInvalid', "Write the ports as in(a: number, b) out(c), with nothing after them.");
}
