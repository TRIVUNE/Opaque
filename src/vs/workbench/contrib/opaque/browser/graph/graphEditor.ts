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
import { CodeEditorWidget } from '../../../../../editor/browser/widget/codeEditor/codeEditorWidget.js';
import { EditOperation } from '../../../../../editor/common/core/editOperation.js';
import { EditorOption } from '../../../../../editor/common/config/editorOptions.js';
import { Range } from '../../../../../editor/common/core/range.js';
import { ILanguageConfigurationService } from '../../../../../editor/common/languages/languageConfigurationRegistry.js';
import { ITextModel } from '../../../../../editor/common/model.js';
import { KeyCode } from '../../../../../base/common/keyCodes.js';
import { ILanguageFeaturesService } from '../../../../../editor/common/services/languageFeatures.js';
import { IResolvedTextEditorModel, ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { getDefinitionsAtPosition } from '../../../../../editor/contrib/gotoSymbol/browser/goToSymbol.js';
import { localize } from '../../../../../nls.js';
import { IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { IEditorOptions, ITextEditorOptions, ITextEditorSelection } from '../../../../../platform/editor/common/editor.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { INotificationService } from '../../../../../platform/notification/common/notification.js';
import { IQuickInputService } from '../../../../../platform/quickinput/common/quickInput.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { DEFAULT_EDITOR_ASSOCIATION, IEditorOpenContext } from '../../../../common/editor.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { IEditorService, SIDE_GROUP } from '../../../../services/editor/common/editorService.js';
import { getSimpleEditorOptions } from '../../../codeEditor/browser/simpleEditorOptions.js';
import { assignmentForm, freeValueName } from '../../common/graph/assignments.js';
import { addArgument, deleteBox, insertLine, nameValue, removeArgument, renameInlet, setPortLine, TextEdit } from '../../common/graph/edit.js';
import { Box, Graph } from '../../common/graph/graph.js';
import { LanguageTable } from '../../common/graph/languages.js';
import { layoutGraph, Place } from '../../common/graph/layout.js';
import { formatPortLine, parsePortLine, PortLine } from '../../common/graph/ports.js';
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

/** The pane-owned code editor for a new line, before the graph is read again. */
class NewBoxEditor {
	readonly store = new DisposableStore();
	height = 0;

	constructor(
		readonly editor: CodeEditorWidget,
		readonly line: number,
		readonly container: HTMLElement,
	) { }

	dispose(): void {
		this.store.dispose();
	}
}

/** A name the user may give a value: letters, digits and _, not starting with a digit. */
const IDENTIFIER = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;

/** Maximum number of visible lines for the new-box editor. */
const NEW_BOX_MAX_LINES = 5;
/** Width of the new-box editor. */
const NEW_BOX_WIDTH = 320;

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
	private readonly _newBox = this._register(new MutableDisposable<NewBoxEditor>());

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
		@ILanguageConfigurationService private readonly _languageConfigurationService: ILanguageConfigurationService,
		@INotificationService private readonly _notificationService: INotificationService,
		@IQuickInputService private readonly _quickInputService: IQuickInputService,
		@IConfigurationService private readonly _configurationService: IConfigurationService,
		@IInstantiationService private readonly _instantiationService: IInstantiationService,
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
		this._register(addDisposableListener(root, EventType.DBLCLICK, event => this._onDoubleClick(event)));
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
		this._newBox.clear();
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
		if (this._newBox.value) {
			// Replace only the drawing: taking the code box out of the page would blur it, which closes it.
			this._graph.firstElementChild?.replaceWith(svgElement(tree));
		} else {
			reset(this._graph, svgElement(tree));
		}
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
		const fromEmptyOutlet = draft.name === '';
		if (fromEmptyOutlet) {
			void this._nameValueAndConnect(draft.from, to, inlet);
		} else {
			this._connect(to, draft.name, inlet);
		}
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
		if (!(target instanceof Element) || target.closest('circle[data-side], path.cord, .new-box, .title')) {
			return;
		}
		const box = target.closest('g.box');
		if (box) {
			this._open(Number(box.getAttribute('data-id')), event.altKey);
			return;
		}
		void this.addCodeBox();
	}

	private _onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			this._cancelDrag();
			return;
		}
		if (event.key === 'n' || event.key === 'N') {
			if (!event.ctrlKey && !event.altKey && !event.metaKey) {
				const active = getWindow(this._root).document.activeElement;
				if (active === this._root) {
					event.preventDefault();
					this.addCodeBox();
					return;
				}
			}
		}
		if (event.key === 'p' || event.key === 'P') {
			if (!event.ctrlKey && !event.altKey && !event.metaKey) {
				const active = getWindow(this._root).document.activeElement;
				if (active === this._root) {
					event.preventDefault();
					void this.setPorts();
					return;
				}
			}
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

	/** Inserts an empty line and opens a code editor for it inside the graph. */
	async addCodeBox(): Promise<void> {
		const state = this._state;
		const textModel = this._textModel;
		const model = textModel?.textEditorModel;
		const input = this.input;
		if (!state || !textModel || !model || !(input instanceof GraphEditorInput)) {
			return;
		}
		if (state.version !== model.getVersionId() || textModel.isReadonly()) {
			return;
		}
		const shown = shownGraph(state.top, openedBoxes(state.top, state.path));
		const selection = this._selection;
		const anchor = (selection?.kind === 'box' ? shown.boxes.find(box => box.id === selection.id) : undefined) ?? shown.boxes.at(-1);
		if (!anchor) {
			return;
		}
		const source = model.getValue();
		const placed: { insertion?: ReturnType<typeof insertLine> } = {};
		const applied = await this._edit((root, table) => {
			placed.insertion = insertLine(source, root, table, anchor, shown.boxes[1]);
			return placed.insertion && [placed.insertion.edit];
		}, localize('opaqueGraph.noLine', "There is no place to add a line here."));
		const insertion = placed.insertion;
		if (!applied || !insertion) {
			return;
		}
		const position = model.getPositionAt(insertion.cursor);
		this._openNewBoxEditor(model, position.lineNumber, position, layoutGraph(shown).places.get(anchor.id), anchor.id === 0);
	}

	/** Writes, replaces or removes the port comment above the selected box. */
	async setPorts(): Promise<void> {
		const selection = this._selection;
		const box = selection?.kind === 'box' ? this._shownBox(selection.id) : undefined;
		if (!box || box.id === 0 || box.kind) {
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
		const boxLine = model.getPositionAt(box.start).lineNumber;
		const existing = boxLine > 1 ? parsePortLine(model.getLineContent(boxLine - 1)) : undefined;
		const current: PortLine = existing ?? { inlets: box.inlets.map(name => ({ name })), outlets: box.outlets.map(name => ({ name })) };
		const value = formatPortLine(current).slice('opx '.length);
		const text = await this._quickInputService.input({
			value,
			prompt: localize('opaqueGraph.setPortsPrompt', "Ports of this box, e.g. in(a: number, b) out(c). Empty removes the line."),
			validateInput: async value => value.trim().length > 0 && !parsePortLine('opx ' + value)
				? localize('opaqueGraph.setPortsInvalid', "Write the ports as in(a: number, b) out(c).")
				: undefined,
		});
		// The line is written only when the user overrides: unchanged text, or clearing a box with no line, changes nothing.
		if (text === undefined || text.trim() === value || (text.trim().length === 0 && !existing)) {
			return;
		}
		const ports = text.trim().length === 0 ? undefined : parsePortLine('opx ' + text);
		await this._edit((_root, _table, source) => [setPortLine(source, box, ports, token)], '');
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

	/**
	 * A cord dragged from an empty outlet: asks for a name for the box's value, then writes the assignment
	 * and the connection as one edit (D24).
	 */
	private async _nameValueAndConnect(from: number, to: number, inlet: string | undefined): Promise<void> {
		const sender = this._shownBox(from);
		const receiver = this._shownBox(to);
		const model = this._textModel?.textEditorModel;
		const state = this._state;
		if (!sender || !receiver || !model || !state) {
			return;
		}
		const shown = shownGraph(state.top, openedBoxes(state.top, state.path));
		const usedNames = shown.boxes.flatMap(box => [...box.inlets, ...box.outlets]);
		const name = await this._quickInputService.input({
			value: freeValueName(usedNames),
			prompt: localize('opaqueGraph.nameValuePrompt', "Name for the value of {0}", sender.label),
			validateInput: async value => IDENTIFIER.test(value.trim()) ? undefined : localize('opaqueGraph.nameValueInvalid', "A name is letters, digits and _, not starting with a digit."),
		});
		if (!name) {
			return;
		}
		const form = assignmentForm(model.getLanguageId());
		const refusal = localize('opaqueGraph.cannotNameValue', "OPX cannot name the value of {0} here; write the assignment in the code.", sender.label);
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
	private async _edit(make: (root: TreeNode, table: LanguageTable, source: string) => TextEdit[] | undefined, refusal: string): Promise<boolean> {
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
				this._notificationService.info(refusal);
			}
			return false;
		}
		if (result.edits.length === 0) {
			return false;
		}
		model.pushStackElement();
		model.pushEditOperations(null, result.edits.map(edit => EditOperation.replace(Range.fromPositions(model.getPositionAt(edit.start), model.getPositionAt(edit.end)), edit.text)), () => null);
		model.pushStackElement();
		return true;
	}

	private _openNewBoxEditor(model: ITextModel, lineNumber: number, position: { lineNumber: number; column: number }, place: Place | undefined, besideParameters: boolean): void {
		if (!this._graph) {
			return;
		}
		this._newBox.clear();

		const container = append(this._graph, $('.new-box'));
		container.style.width = `${NEW_BOX_WIDTH}px`;
		if (place) {
			container.style.left = `${besideParameters ? place.x + place.width + 60 : place.x}px`;
			container.style.top = `${besideParameters ? place.y : place.y + place.height + 20}px`;
		}

		const options = getSimpleEditorOptions(this._configurationService);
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

		const editor = this._instantiationService.createInstance(CodeEditorWidget, container, options, { isSimpleWidget: false });
		const box = new NewBoxEditor(editor, lineNumber, container);
		box.store.add(editor);
		box.store.add({ dispose: () => container.remove() });
		editor.setModel(model);

		const originalLineCount = model.getLineCount();
		const updateHiddenAreas = () => {
			const extraLines = Math.max(0, model.getLineCount() - originalLineCount);
			const endLine = Math.min(model.getLineCount(), lineNumber + Math.min(extraLines, NEW_BOX_MAX_LINES - 1));
			const ranges: Range[] = [];
			if (lineNumber > 1) {
				ranges.push(new Range(1, 1, lineNumber - 1, 1));
			}
			if (endLine < model.getLineCount()) {
				ranges.push(new Range(endLine + 1, 1, model.getLineCount(), model.getLineMaxColumn(model.getLineCount())));
			}
			editor.setHiddenAreas(ranges, this);
			const visibleLines = endLine - lineNumber + 1;
			const lineHeight = editor.getOption(EditorOption.lineHeight);
			const height = Math.max(24, visibleLines * lineHeight);
			if (height !== box.height) {
				box.height = height;
				container.style.height = `${height}px`;
				editor.layout(new Dimension(NEW_BOX_WIDTH, height));
			}
		};

		this._newBox.value = box;
		updateHiddenAreas();
		editor.setPosition(position);
		editor.revealPositionInCenterIfOutsideViewport(position);
		editor.focus();

		box.store.add(editor.onDidChangeModelContent(() => updateHiddenAreas()));

		let closing = false;
		const close = async () => {
			if (closing) {
				return;
			}
			closing = true;
			this._newBox.clear();
			await this._trimEmptyLine(model, lineNumber, originalLineCount);
		};

		box.store.add(editor.onDidBlurEditorText(() => { void close(); }));
		box.store.add(editor.onKeyDown(e => {
			if (e.keyCode === KeyCode.Escape) {
				e.preventDefault();
				e.stopPropagation();
				void close();
			}
			const isCtrlEnter = (e.ctrlKey || e.metaKey) && e.keyCode === KeyCode.Enter;
			if (isCtrlEnter) {
				e.preventDefault();
				e.stopPropagation();
				void close();
			}
		}));
	}

	private async _trimEmptyLine(model: ITextModel, lineNumber: number, originalLineCount: number): Promise<void> {
		if (lineNumber < 1 || lineNumber > model.getLineCount()) {
			return;
		}
		if (model.getLineContent(lineNumber).trim().length !== 0) {
			return;
		}
		if (model.getLineCount() < originalLineCount) {
			return;
		}
		const start = lineNumber === 1 ? model.getOffsetAt({ lineNumber: 1, column: 1 }) : model.getOffsetAt({ lineNumber: lineNumber - 1, column: model.getLineMaxColumn(lineNumber - 1) });
		const end = lineNumber === 1 && model.getLineCount() > 1
			? model.getOffsetAt({ lineNumber: 2, column: 1 })
			: model.getOffsetAt({ lineNumber, column: model.getLineMaxColumn(lineNumber) });
		const textModel = this._textModel;
		const input = this.input;
		if (!textModel || textModel.textEditorModel !== model || !(input instanceof GraphEditorInput) || textModel.isReadonly()) {
			return;
		}
		model.pushStackElement();
		model.pushEditOperations(null, [EditOperation.replace(Range.fromPositions(model.getPositionAt(start), model.getPositionAt(end)), '')], () => null);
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
