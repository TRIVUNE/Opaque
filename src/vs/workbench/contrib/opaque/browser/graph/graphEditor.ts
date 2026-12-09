/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { $, append } from '../../../../../base/browser/dom.js';
import { CancellationToken } from '../../../../../base/common/cancellation.js';
import { DisposableStore } from '../../../../../base/common/lifecycle.js';
import { basename } from '../../../../../base/common/resources.js';
import { ITextModelService } from '../../../../../editor/common/services/resolverService.js';
import { localize } from '../../../../../nls.js';
import { IEditorOptions } from '../../../../../platform/editor/common/editor.js';
import { IStorageService } from '../../../../../platform/storage/common/storage.js';
import { ITelemetryService } from '../../../../../platform/telemetry/common/telemetry.js';
import { IThemeService } from '../../../../../platform/theme/common/themeService.js';
import { EditorPane } from '../../../../browser/parts/editor/editorPane.js';
import { IEditorOpenContext } from '../../../../common/editor.js';
import { IEditorGroup } from '../../../../services/editor/common/editorGroupsService.js';
import { GraphEditorInput } from './graphEditorInput.js';
import { IGraphLanguageService } from './graphLanguageService.js';

/**
 * Editor pane that shows a file as a graph. For now it only shows the name and box count of the file's first function.
 */
export class GraphEditor extends EditorPane {

	static readonly ID = 'workbench.editor.opaqueGraph';

	private _label: HTMLElement | undefined;

	private readonly _inputDisposables = this._register(new DisposableStore());

	constructor(
		group: IEditorGroup,
		@ITelemetryService telemetryService: ITelemetryService,
		@IThemeService themeService: IThemeService,
		@IStorageService storageService: IStorageService,
		@ITextModelService private readonly _textModelService: ITextModelService,
		@IGraphLanguageService private readonly _graphLanguageService: IGraphLanguageService,
	) {
		super(GraphEditor.ID, group, telemetryService, themeService, storageService);
	}

	protected createEditor(parent: HTMLElement): void {
		this._label = append(parent, $('.opaque-graph-editor'));
	}

	override async setInput(input: GraphEditorInput, options: IEditorOptions | undefined, context: IEditorOpenContext, token: CancellationToken): Promise<void> {
		await super.setInput(input, options, context, token);
		this._inputDisposables.clear();

		const reference = await this._textModelService.createModelReference(input.resource);
		if (token.isCancellationRequested || this.input !== input) {
			reference.dispose();
			return;
		}
		this._inputDisposables.add(reference);

		const model = reference.object.textEditorModel;
		const name = basename(input.resource);
		const update = async () => {
			const version = model.getVersionId();
			let text: string;
			try {
				const graph = await this._graphLanguageService.readGraph(model.getValue(), model.getLanguageId(), name, 0);
				text = graph ? localize('opaqueGraph.boxCount', "{0}: {1} boxes", graph.name, graph.boxes.length) : localize('opaqueGraph.noFunction', "No function found");
			} catch {
				text = localize('opaqueGraph.noGrammar', "No grammar for {0}", model.getLanguageId());
			}
			// A later edit or another input may have started a newer read while this one ran.
			if (this._label && this.input === input && model.getVersionId() === version) {
				this._label.textContent = text;
			}
		};
		update();
		this._inputDisposables.add(model.onDidChangeContent(update));
	}

	override clearInput(): void {
		this._inputDisposables.clear();
		if (this._label) {
			this._label.textContent = '';
		}
		super.clearInput();
	}

	layout(): void {
		// Nothing to lay out yet: the pane only shows one line of text.
	}
}
