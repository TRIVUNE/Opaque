/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import './media/graphEditor.css';
import type { Node as TreeNode } from '@vscode/tree-sitter-wasm';
import { $, addDisposableListener, append, Dimension, EventType, getWindow, reset, size } from '../../../../../base/browser/dom.js';
import { RunOnceScheduler } from '../../../../../base/common/async.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { DisposableMap, DisposableStore, MutableDisposable } from '../../../../../base/common/lifecycle.js';
import { ResourceMap } from '../../../../../base/common/map.js';
import { basename, isEqual } from '../../../../../base/common/resources.js';
import { ICodeEditor } from '../../../../../editor/browser/editorBrowser.js';
import { ICodeEditorService } from '../../../../../editor/browser/services/codeEditorService.js';
import { EditOperation } from '../../../../../editor/common/core/editOperation.js';
import { Range } from '../../../../../editor/common/core/range.js';
import { ITextModel } from '../../../../../editor/common/model.js';
import { ILanguageFeaturesService } from '../../../../../editor/common/services/languageFeatures.js';
import { IResolvedTextEditorModel, ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { getDefinitionsAtPosition } from '../../../../../editor/contrib/gotoSymbol/browser/goToSymbol.js';
import { localize } from '../../../../../nls.js';
import { IEditorOptions, ITextEditorOptions, ITextEditorSelection } from '../../../../../platform/editor/common/editor.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { DEFAULT_EDITOR_ASSOCIATION, IEditorOpenContext } from '../../../../common/editor.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { IEditorService, SIDE_GROUP } from '../../../../services/editor/common/editorService.js';
import { addArgument, deleteBox, removeArgument, renameInlet, TextEdit } from '../../common/graph/edit.js';
import { Box, Graph } from '../../common/graph/graph.js';
import { LanguageTable } from '../../common/graph/languages.js';
import { layoutGraph } from '../../common/graph/layout.js';
import { renderTree } from '../../common/graph/render.js';
import { GraphEditorInput } from './graphEditorInput.js';
import { IGraphLanguageService } from './graphLanguageService.js';
import { svgElement } from './svgElement.js';

/** Wait after a change of the text or the cursor before the graph is read again. */
const READ_DELAY = 150;

/** The graph read from one model version, and the boxes opened in it. */
interface GraphState {
	top: Graph;
	version: number; // the model version the graph was read from
	path: number[];  // ids of the opened boxes, outermost first
}

/** The selected box or cord. */
type GraphSelection = { kind: 'box'; id: number } | { kind: 'cord'; from: number; to: number; name: string };

/** The cord being dragged from an outlet. */
interface Draft {
	from: number;
	name: string;
	start: { x: number; y: number };
	svg: SVGSVGElement;
	path: SVGPathElement;
}

/**
 * Editor pane that shows the function at the cursor as boxes joined by cords. Each gesture is one text edit.
 */
export class GraphEditor extends EditorPane {

	static readonly ID = 'workbench.editor.opaqueGraph';

	private _root: HTMLElement | undefined;
	private _title: HTMLElement | undefined;
	private _graph: HTMLElement | undefined;

	/** The offset whose function is shown, per file. */
	private readonly _offsets = new ResourceMap<number>();
	private _textModel: IResolvedTextEditorModel | undefined;
	private _state: GraphState | undefined;
	/** What is drawn now, so a read that changes nothing keeps the drawing, the selection and a drag. */
	private _drawn: string | undefined;
	private _reads = 0;
	private _selection: GraphSelection | undefined;
	private _draft: Draft | undefined;
	/** A drag ends with a click on the common ancestor; that click must not clear the selection. */
	private _suppressClick = false;

	private readonly _inputDisposables = this._register(new DisposableStore());
	private readonly _dragListeners = this._register(new MutableDisposable<DisposableStore>());
	private readonly _readScheduler = this._register(new RunOnceScheduler(() => this._read(), READ_DELAY));

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@ITextModelService private readonly _textModelService: ITextModelService,
		@IGraphLanguageService private readonly _graphLanguageService: IGraphLanguageService,
		@ICodeEditorService private readonly _codeEditorService: ICodeEditorService,
		@IEditorService private readonly _editorService: IEditorService,
		@ILanguageFeaturesService private readonly _languageFeaturesService: ILanguageFeaturesService,
		@INotificationService private readonly _notificationService: INotificationService,
	) {
		super(GraphEditor.ID, group, telemetryService, themeService, storageService);
	}

	protected createEditor(parent: HTMLElement): void {
		const root = this._root = append(parent, $('.opaque-graph-editor'));
		root.tabIndex = 0;
		const title = this._title = append(root, $('.title'));
		const graph = this._graph = append(root, $('.graph'));

		this._register(addDisposableListener(title, EventType.CLICK, event => {
			const crumb = event.target instanceof Element ? event.target.closest('[data-depth]') : null;
			if (crumb && this._state) {
				this._state.path = this._state.path.slice(0, Number(crumb.getAttribute('data-depth')));
				this._draw();
			}
		}));
		this._register(addDisposableListener(graph, EventType.POINTER_DOWN, event => this._onPointerDown(event)));
		this._register(addDisposableListener(graph, EventType.CLICK, event => this._onClick(event)));
		this._register(addDisposableListener(graph, EventType.DBLCLICK, event => this._onDoubleClick(event)));
		this._register(addDisposableListener(root, EventType.KEY_DOWN, event => this._onKeyDown(event)));
	}

	override async setInput(input: GraphEditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		this._inputDisposables.clear();
		this._textModel = undefined;
		this._state = undefined;
		this._selection = undefined;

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

		// The graph follows the cursor of any text editor showing the same file.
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

		await this._read();
	}

	override setOptions(options: IEditorOptions | undefined): void {
		super.setOptions(options);
		const model = this._textModel?.textEditorModel;
		if (model && this._rememberSelection(model, options)) {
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
		this._textModel = undefined;
		this._state = undefined;
		this._selection = undefined;
		this._drawn = undefined;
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

	/** Stores the start of the selection in the options as the offset to show; false when the options have none. */
	private _rememberSelection(model: ITextModel, options: IEditorOptions | undefined): boolean {
		const selection: ITextEditorSelection | undefined = (options as ITextEditorOptions | undefined)?.selection;
		if (!selection) {
			return false;
		}
		this._offsets.set(model.uri, model.getOffsetAt({ lineNumber: selection.startLineNumber, column: selection.startColumn }));
		return true;
	}

	/** Reads the graph at the remembered offset and draws it. A later read wins over an earlier one still running. */
	private async _read(): Promise<void> {
		const input = this.input;
		const model = this._textModel?.textEditorModel;
		if (!(input instanceof GraphEditorInput) || !model) {
			return;
		}
		this._readScheduler.cancel();
		const read = ++this._reads;
		const version = model.getVersionId();
		let graph: Graph | undefined;
		try {
			graph = await this._graphLanguageService.readGraph(model.getValue(), model.getLanguageId(), basename(input.resource), this._offsets.get(model.uri) ?? 0);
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
			this._showMessage(localize('opaqueGraph.noFunction', "No function at the cursor."));
			return;
		}
		this._state = { top: graph, version, path: this._state?.path ?? [] };
		this._draw();
	}

	private _showMessage(text: string): void {
		if (!this._title || !this._graph || this._drawn === text) {
			return;
		}
		this._drawn = text;
		this._cancelDrag();
		this._title.textContent = text;
		reset(this._graph);
		this._paintSelection();
	}

	/** Draws the shown graph: the top graph, or the first branch of the last opened box. */
	private _draw(): void {
		const state = this._state;
		if (!state || !this._title || !this._graph) {
			return;
		}
		const opened = openedBoxes(state.top, state.path);
		state.path = opened.map(box => box.id);
		const graph = shownGraph(state.top, opened);
		const names = [state.top.name, ...opened.map(box => box.label)];
		const tree = renderTree(graph, layoutGraph(graph));
		const drawn = JSON.stringify([names, tree]);
		if (drawn === this._drawn) {
			return;
		}
		this._drawn = drawn;
		this._cancelDrag();

		// Every name but the last is a breadcrumb back to its graph.
		const crumbs: Array<HTMLElement | string> = [];
		for (const [depth, name] of names.entries()) {
			if (depth > 0) {
				crumbs.push(' \u203a ');
			}
			crumbs.push(depth < names.length - 1 ? $('span.crumb', { 'data-depth': String(depth) }, name) : name);
		}
		reset(this._title, ...crumbs);
		reset(this._graph, svgElement(tree));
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
	}

	private _onPointerDown(event: PointerEvent): void {
		this._suppressClick = false;
		const outlet = event.target instanceof Element ? event.target.closest('circle[data-side="out"]') : null;
		const svg = this._graph?.querySelector('svg');
		if (!outlet || !svg || event.button !== 0) {
			return;
		}
		event.preventDefault();
		this._cancelDrag();
		const path = svgElement({ tag: 'path', attributes: { class: 'draft' } }) as SVGPathElement;
		svg.appendChild(path);
		this._draft = {
			from: Number(outlet.getAttribute('data-box')),
			name: outlet.getAttribute('data-name') ?? '',
			start: { x: Number(outlet.getAttribute('cx')), y: Number(outlet.getAttribute('cy')) },
			svg,
			path,
		};
		const listeners = new DisposableStore();
		const targetWindow = getWindow(svg);
		listeners.add(addDisposableListener(targetWindow, EventType.POINTER_MOVE, (moveEvent: PointerEvent) => this._onDragMove(moveEvent)));
		listeners.add(addDisposableListener(targetWindow, EventType.POINTER_UP, (upEvent: PointerEvent) => this._onDragEnd(upEvent)));
		this._dragListeners.value = listeners;
		this._onDragMove(event);
	}

	private _onDragMove(event: PointerEvent): void {
		const draft = this._draft;
		const matrix = draft?.svg.getScreenCTM();
		if (!draft || !matrix) {
			return;
		}
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		const bend = Math.max(40, (point.x - draft.start.x) / 2);
		draft.path.setAttribute('d', `M ${draft.start.x} ${draft.start.y} C ${draft.start.x + bend} ${draft.start.y} ${point.x - bend} ${point.y} ${point.x} ${point.y}`);
	}

	private _cancelDrag(): void {
		this._draft?.path.remove();
		this._draft = undefined;
		this._dragListeners.clear();
	}

	/** Dropping on a box passes the cord's value to it; dropping on an inlet makes that inlet read it instead (D25). */
	private _onDragEnd(event: PointerEvent): void {
		const draft = this._draft;
		if (!draft) {
			return;
		}
		this._cancelDrag();
		this._suppressClick = true;
		const target = getWindow(draft.svg).document.elementFromPoint(event.clientX, event.clientY);
		if (!target || !this._graph?.contains(target)) {
			return;
		}
		const box = target.closest('g.box');
		const to = Number(box?.getAttribute('data-id'));
		if (!box || to === draft.from) {
			return;
		}
		const inlet = target.closest('circle[data-side="in"]')?.getAttribute('data-name') ?? undefined;
		this._connect(to, draft.name, inlet);
	}

	private _onClick(event: MouseEvent): void {
		if (this._suppressClick) {
			this._suppressClick = false;
			return;
		}
		const target = event.target;
		if (!(target instanceof Element) || target.closest('circle[data-side]')) {
			return;
		}
		const cord = target.closest('[data-from]');
		const box = target.closest('g.box');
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

	private _onDoubleClick(event: MouseEvent): void {
		const target = event.target;
		if (!(target instanceof Element) || target.closest('circle[data-side]')) {
			return;
		}
		const box = target.closest('g.box');
		if (box) {
			this._open(Number(box.getAttribute('data-id')), event.altKey);
		}
	}

	private _onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			this._cancelDrag();
			return;
		}
		const selection = this._selection;
		if ((event.key !== 'Delete' && event.key !== 'Backspace') || !selection) {
			return;
		}
		event.preventDefault();
		if (selection.kind === 'cord') {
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
		if (!state || state.version !== this._textModel?.textEditorModel.getVersionId()) {
			return undefined;
		}
		return shownGraph(state.top, openedBoxes(state.top, state.path)).boxes.find(box => box.id === id);
	}

	private _connect(to: number, name: string, inlet: string | undefined): void {
		const box = this._shownBox(to);
		if (!box) {
			return;
		}
		if (inlet !== undefined) {
			// The inlet's old cord goes with the rename, so the new cord replaces it in one edit.
			this._edit((root, table) => renameInlet(root, table, box, inlet, name), '');
			return;
		}
		this._edit((root, table) => addArgument(root, table, box, name), localize('opaqueGraph.noCall', "{0} has no call to pass {1} to.", box.label, name));
	}

	/** Deleting a cord removes the argument it feeds (D25). */
	private _deleteCord(to: number, name: string): void {
		const box = this._shownBox(to);
		if (box) {
			this._edit((root, table) => removeArgument(root, table, box, name), localize('opaqueGraph.argumentInExpression', "{0} is used inside an expression in {1}; change it in the code.", name, box.label));
		}
	}

	private _deleteBox(id: number): void {
		const box = this._shownBox(id);
		if (box) {
			this._edit((root, table, source) => deleteBox(source, root, table, box), localize('opaqueGraph.boxInCall', "{0} is inside another call; change it in the code.", box.label));
		}
	}

	/**
	 * Applies the edits that `make` finds on a fresh tree of the text, as one undo stop.
	 * Shows `refusal` when `make` finds none, and does nothing when the text changed since the graph was read.
	 */
	private async _edit(make: (root: TreeNode, table: LanguageTable, source: string) => TextEdit[] | undefined, refusal: string): Promise<void> {
		const textModel = this._textModel;
		const version = this._state?.version;
		const model = textModel?.textEditorModel;
		const input = this.input;
		if (!textModel || !model || model.getVersionId() !== version || !(input instanceof GraphEditorInput) || textModel.isReadonly()) {
			return;
		}
		const source = model.getValue();
		const result = await this._graphLanguageService.withTree(source, model.getLanguageId(), basename(input.resource), (root, table) => ({ edits: make(root, table, source) }));
		if (!result || model.getVersionId() !== version) {
			return;
		}
		if (!result.edits) {
			this._notificationService.info(refusal);
			return;
		}
		if (result.edits.length === 0) {
			return;
		}
		model.pushStackElement();
		model.pushEditOperations(null, result.edits.map(edit => EditOperation.replace(Range.fromPositions(model.getPositionAt(edit.start), model.getPositionAt(edit.end)), edit.text)), () => null);
		model.pushStackElement();
	}

	/** Opens the box: an if or loop shows its inner graph, a call its callee's graph, anything else its code. With `reveal`, always its code. */
	private async _open(id: number, reveal: boolean): Promise<void> {
		const box = this._shownBox(id);
		const state = this._state;
		const model = this._textModel?.textEditorModel;
		if (!box || !state || !model) {
			return;
		}
		if (!reveal && box.branches?.length) {
			state.path = [...state.path, box.id];
			this._draw();
			return;
		}
		if (reveal || !await this._openCallee(model, box)) {
			await this._showCode(model, box);
		}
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

	/** Opens the definition of the box's callee in the graph view; false when the callee has no definition. */
	private async _openCallee(model: ITextModel, box: Box): Promise<boolean> {
		const index = model.getValue().indexOf(box.label, box.start);
		if (index < 0 || index >= box.end) {
			return false;
		}
		const definitions = await getDefinitionsAtPosition(this._languageFeaturesService.definitionProvider, model, model.getPositionAt(index), false, CancellationToken.None);
		const target = definitions[0];
		if (!target) {
			return false;
		}
		// The graph reads the selection's start as the offset of the function to show.
		await this._editorService.openEditor({ resource: target.uri, options: { override: GraphEditorInput.EDITOR_ID, selection: target.range } });
		return true;
	}
}

/** The boxes opened along `ids`, outermost first. Stops at the first id that is no box with branches. */
function openedBoxes(top: Graph, ids: readonly number[]): Box[] {
	const opened: Box[] = [];
	let graph = top;
	for (const id of ids) {
		const box = graph.boxes.find(entry => entry.id === id);
		const next = box?.branches?.[0]?.graph;
		if (!box || !next) {
			break;
		}
		opened.push(box);
		graph = next;
	}
	return opened;
}

/** The graph the pane shows: the top graph, or the first branch of the last opened box. */
function shownGraph(top: Graph, opened: readonly Box[]): Graph {
	return opened.at(-1)?.branches?.[0]?.graph ?? top;
}
