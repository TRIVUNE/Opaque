/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { basename, isEqual } from '../../../../../base/common/resources.js';
import { URI, UriComponents } from '../../../../../base/common/uri.js';
import { localize } from '../../../../../nls.js';
import { IResourceEditorInput } from '../../../../../platform/editor/common/editor.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { GroupIdentifier, IEditorSerializer, IRevertOptions, IUntypedEditorInput } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';
import { ITextFileSaveOptions, ITextFileService } from '../../../../services/textfile/common/textfiles.js';
import type { GraphLevel } from '../../common/graph/levels.js';

export type { GraphLevel };

/**
 * Editor input that shows one file as a graph. Its unsaved state, save and revert are those of the file.
 */
export class GraphEditorInput extends EditorInput {

	static readonly ID = 'workbench.input.opaqueGraph';

	static readonly EDITOR_ID = 'opaque.graph';

	constructor(
		/** A workspace folder for the repository level, else the file. */
		readonly resource: URI,
		readonly level: GraphLevel = 'function',
		@ITextFileService private readonly _textFileService: ITextFileService,
	) {
		super();
		this._register(this._textFileService.files.onDidChangeDirty(model => {
			if (isEqual(model.resource, this.resource)) {
				this._onDidChangeDirty.fire();
			}
		}));
	}

	override get typeId(): string {
		return GraphEditorInput.ID;
	}

	override get editorId(): string {
		return GraphEditorInput.EDITOR_ID;
	}

	override getName(): string {
		if (this.level === 'repository') {
			return localize('opaqueGraph.workspaceInputName', "{0} (Workspace Graph)", basename(this.resource));
		}
		if (this.level === 'file') {
			return localize('opaqueGraph.fileInputName', "{0} (File Graph)", basename(this.resource));
		}
		return localize('opaqueGraph.inputName', "{0} (Graph)", basename(this.resource));
	}

	override isDirty(): boolean {
		return this.level !== 'repository' && this._textFileService.isDirty(this.resource);
	}

	override async save(group: GroupIdentifier, options?: ITextFileSaveOptions): Promise<EditorInput | undefined> {
		const saved = await this._textFileService.save(this.resource, options);
		return saved ? this : undefined;
	}

	override async revert(group: GroupIdentifier, options?: IRevertOptions): Promise<void> {
		await this._textFileService.revert(this.resource, options);
	}

	override matches(otherInput: EditorInput | IUntypedEditorInput): boolean {
		return super.matches(otherInput) || (otherInput instanceof GraphEditorInput && isEqual(this.resource, otherInput.resource) && this.level === otherInput.level);
	}

	override toUntyped(): IResourceEditorInput {
		return { resource: this.resource, options: { override: this.editorId } };
	}
}

interface ISerializedGraphEditorInput {
	readonly resource: UriComponents;
	/** Missing in data saved before levels existed. */
	readonly level?: GraphLevel;
	/** Only in data saved before levels existed: true is the repository level. */
	readonly isWorkspace?: boolean;
}

/**
 * Stores the file of a graph editor so its tab survives a window reload.
 */
export class GraphEditorInputSerializer implements IEditorSerializer {

	canSerialize(editor: EditorInput): boolean {
		return editor instanceof GraphEditorInput;
	}

	serialize(editor: EditorInput): string | undefined {
		if (!(editor instanceof GraphEditorInput)) {
			return undefined;
		}
		return JSON.stringify({ resource: editor.resource.toJSON(), level: editor.level } satisfies ISerializedGraphEditorInput);
	}

	deserialize(instantiationService: IInstantiationService, serializedEditor: string): GraphEditorInput {
		const data: ISerializedGraphEditorInput = JSON.parse(serializedEditor);
		const level = data.level ?? (data.isWorkspace ? 'repository' : 'function');
		return instantiationService.createInstance(GraphEditorInput, URI.revive(data.resource), level);
	}
}
