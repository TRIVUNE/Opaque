/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import type * as TreeSitter from '@vscode/tree-sitter-wasm';
import type { ModuleImport } from './fileCache.js';
import { readImports } from './imports.js';
import type { LanguageTable, ModulePaths } from './languages.js';
import { filePurpose } from './purpose.js';

/** What the workspace graph reads from one parsed file. */
export interface FileParts {
	imports: ModuleImport[];
	rules?: ModulePaths;
	purpose?: string;
}

/** The imports, module rules and purpose of the file whose syntax tree starts at `root`. */
export function readFileParts(root: TreeSitter.Node, table: LanguageTable): FileParts {
	return {
		imports: readImports(root, table).map(({ module, names }): ModuleImport => ({ module, names: names.map(({ name, typeOnly }) => typeOnly ? { name, typeOnly } : { name }) })),
		rules: table.modulePaths,
		purpose: filePurpose(root),
	};
}
