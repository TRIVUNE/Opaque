/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { URI } from '../../../../../base/common/uri.js';
import { localize } from '../../../../../nls.js';
import { IEditorSerializer, IUntypedEditorInput } from '../../../../common/editor.js';
import { EditorInput } from '../../../../common/editor/editorInput.js';

/**
 * Editor input of the start page. It has no resource, so only one start page exists per group.
 */
export class StartEditorInput extends EditorInput {

	static readonly ID = 'workbench.input.opaqueStart';

	override get typeId(): string {
		return StartEditorInput.ID;
	}

	override get resource(): URI | undefined {
		return undefined;
	}

	override getName(): string {
		return localize('opaqueStart.inputName', "Start");
	}

	override matches(otherInput: EditorInput | IUntypedEditorInput): boolean {
		return super.matches(otherInput) || otherInput instanceof StartEditorInput;
	}
}

/**
 * Lets the start page tab survive a window reload. The input has no state to store.
 */
export class StartEditorInputSerializer implements IEditorSerializer {

	canSerialize(editor: EditorInput): boolean {
		return editor instanceof StartEditorInput;
	}

	serialize(editor: EditorInput): string | undefined {
		return editor instanceof StartEditorInput ? '{}' : undefined;
	}

	deserialize(): StartEditorInput {
		return new StartEditorInput();
	}
}
