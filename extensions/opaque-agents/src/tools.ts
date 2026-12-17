/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// Opens the tools side bar's page for the folder of a terminal. It has no `vscode` import, so its rules are tested
// with injected dependencies.

import type { BridgeConnection } from './bridge.ts';

/** The connection and engine functions the tools need. */
export interface ToolsDependencies {
	readonly connection: Pick<BridgeConnection, 'call'>;
	addProject(folder: string): Promise<void>;
	/** The page's address, with a new sign-in when the page asked for one again. */
	nextUrl(again: boolean): Promise<string | undefined>;
}

/** The page of one folder: its address, and the frame name that tells the page what to show. */
export interface ToolsPage {
	readonly url: string;
	readonly name: string;
}

/**
 * Opens the tools view for the folder of a terminal. The folder comes from `hc`, never from the webview.
 * @param dependencies The injected connection and engine functions.
 * @param address The terminal address chosen by the extension.
 * @param again Whether the page asked for a new sign-in.
 */
export async function openTools(dependencies: ToolsDependencies, address: string, again: boolean): Promise<ToolsPage> {
	const info = await dependencies.connection.call<{ readonly cwd?: unknown; readonly foreground?: { readonly cwd?: unknown } | null }>('terminal.get', { terminal: address });
	// The terminal's `cwd` is where it started; the foreground program's is where it is now.
	const folder = info.foreground?.cwd ?? info.cwd;
	if (typeof folder !== 'string' || folder === '') {
		throw new Error('The pane has no folder.');
	}
	const url = await dependencies.nextUrl(again);
	if (url === undefined) {
		throw new Error('The tools did not start.');
	}
	// Not awaited: adding the folder takes a second, and the page waits for the project while it loads.
	void dependencies.addProject(folder).catch(() => undefined);
	return { url, name: JSON.stringify({ opx: 'tools', folder }) };
}
