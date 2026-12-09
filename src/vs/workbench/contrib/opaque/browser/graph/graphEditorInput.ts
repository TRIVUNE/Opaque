/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { basename, isEqual } from '../../../../../base/common/resources.js';
import { URI, UriComponents } from '../../../../../base/common/uri.js';
import { localize } from '../../../../../nls.js';
import { IResourceEditorInput } from '../../../../../platform/editor/common/editor.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { IEditorSerializer, IUntypedEditorInput } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';

/**
 * Editor input that shows one file as a graph.
 */
export class GraphEditorInput extends EditorInput {

	static readonly ID = 'workbench.input.opaqueGraph';

	static readonly EDITOR_ID = 'opaque.graph';

	constructor(readonly resource: URI) {
		super();
	}

	override get typeId(): string {
		return GraphEditorInput.ID;
	}

	override get editorId(): string {
		return GraphEditorInput.EDITOR_ID;
	}

	override getName(): string {
		return localize('opaqueGraph.inputName', "{0} (Graph)", basename(this.resource));
	}

	override matches(otherInput: EditorInput | IUntypedEditorInput): boolean {
		return super.matches(otherInput) || (otherInput instanceof GraphEditorInput && isEqual(this.resource, otherInput.resource));
	}

	override toUntyped(): IResourceEditorInput {
		return { resource: this.resource, options: { override: this.editorId } };
	}
}

interface ISerializedGraphEditorInput {
	readonly resource: UriComponents;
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
		return JSON.stringify({ resource: editor.resource.toJSON() } satisfies ISerializedGraphEditorInput);
	}

	deserialize(instantiationService: IInstantiationService, serializedEditor: string): GraphEditorInput {
		const data: ISerializedGraphEditorInput = JSON.parse(serializedEditor);
		return instantiationService.createInstance(GraphEditorInput, URI.revive(data.resource));
	}
}
