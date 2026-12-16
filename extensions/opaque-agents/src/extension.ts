/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { promisify } from 'node:util';
import * as vscode from 'vscode';
import { connectDeviceArgs, pairingArgs, readEnvironmentId, readPairingUrl, serveArgs, serverEnvironment, serverUrl, t3Invocation, type AfterExit } from './server.ts';

const run = promisify(execFile);
const installPage = 'https://github.com/pingdotgg/t3code#readme';
/** The T3 Code that OPX's tab is signed in to. The tab keeps the sign-in itself, as a cookie. */
const signedInKey = 'signedInEnvironment';
/** The first start downloads T3 Code, which takes minutes. */
const startTimeoutMs = 10 * 60_000;

function port(): number {
	return vscode.workspace.getConfiguration('opaqueAgents').get<number>('port', 3773);
}

/** The id of the T3 Code that answers on this computer, or undefined when none does. */
async function runningEnvironment(): Promise<string | undefined> {
	try {
		const response = await fetch(`${serverUrl(port())}/.well-known/t3/environment`, { signal: AbortSignal.timeout(2000) });
		return response.ok ? readEnvironmentId(await response.text()) : undefined;
	} catch {
		return undefined;
	}
}

/** Whether the `t3` command is installed. It does not run it, because the first run downloads T3 Code. */
async function isInstalled(): Promise<boolean> {
	try {
		await (process.platform === 'win32' ? run('where.exe', ['t3'], { windowsHide: true }) : run('/bin/sh', ['-c', 'command -v t3']));
		return true;
	} catch {
		return false;
	}
}

/**
 * Runs T3 Code's command in a terminal of OPX, where the user sees it and can stop it.
 * @param name The terminal's name.
 * @param args T3 Code's arguments.
 * @param afterExit Whether the terminal stays open when the command ends.
 * @param location The panel, or an editor tab when there is much to read.
 */
function runInTerminal(name: string, args: readonly string[], afterExit: AfterExit, location: vscode.TerminalLocation): vscode.Terminal {
	const { file, args: shellArgs } = t3Invocation(process.platform, args, afterExit);
	return vscode.window.createTerminal({ name, location, shellPath: file, shellArgs: [...shellArgs], cwd: homedir(), env: { ...serverEnvironment }, iconPath: new vscode.ThemeIcon('robot') });
}

/**
 * Starts T3 Code in a terminal and waits until it answers. Returns undefined when the user cancels or it ends.
 * Closing the terminal, or OPX, stops it.
 */
async function startServer(): Promise<string | undefined> {
	const terminal = runInTerminal(vscode.l10n.t('T3 Code'), serveArgs(port()), 'close', vscode.TerminalLocation.Panel);
	const title = vscode.l10n.t('Starting T3 Code. The first start downloads it and takes a few minutes.');
	return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title, cancellable: true }, async (_progress, token) => {
		const deadline = Date.now() + startTimeoutMs;
		while (!token.isCancellationRequested && terminal.exitStatus === undefined && Date.now() < deadline) {
			const environment = await runningEnvironment();
			if (environment !== undefined) {
				return environment;
			}
			await new Promise(resolve => setTimeout(resolve, 1000));
		}
		if (token.isCancellationRequested) {
			terminal.dispose();
		} else {
			terminal.show();
			vscode.window.showErrorMessage(vscode.l10n.t('T3 Code did not start. Its terminal shows why.'));
		}
		return undefined;
	});
}

let starting: Promise<string | undefined> | undefined;

/** The id of T3 Code on this computer, started when it does not run yet. */
async function ensureServer(): Promise<string | undefined> {
	const running = await runningEnvironment();
	if (running !== undefined) {
		return running;
	}
	if (!await isInstalled()) {
		const show = vscode.l10n.t('Show How to Install It');
		if (await vscode.window.showErrorMessage(vscode.l10n.t('T3 Code is not installed on this computer.'), show) === show) {
			await vscode.env.openExternal(vscode.Uri.parse(installPage));
		}
		return undefined;
	}
	starting ??= startServer().finally(() => starting = undefined);
	return starting;
}

/** Asks T3 Code for a one-time sign-in address for this tab. The address is a secret: it is never logged or stored. */
async function createPairingUrl(): Promise<string | undefined> {
	const { file, args } = t3Invocation(process.platform, pairingArgs(port()));
	try {
		const { stdout } = await run(file, [...args], { cwd: homedir(), timeout: 60_000, windowsHide: true });
		return readPairingUrl(stdout, port());
	} catch {
		return undefined;
	}
}

/**
 * Opens T3 Code in a browser tab of OPX and signs the tab in when needed.
 * @param context Where OPX remembers that the tab is signed in.
 * @param options Whether to open a second tab at the side, and whether to sign in again.
 */
async function openAgents(context: vscode.ExtensionContext, options: { readonly toSide?: boolean; readonly signIn?: boolean }): Promise<void> {
	const environment = await ensureServer();
	if (environment === undefined) {
		return;
	}
	let url = serverUrl(port());
	if (options.signIn || context.globalState.get(signedInKey) !== environment) {
		const pairingUrl = await createPairingUrl();
		if (pairingUrl === undefined) {
			vscode.window.showErrorMessage(vscode.l10n.t('T3 Code gave no sign-in for this tab. Copy the code from its terminal into the page.'));
		} else {
			url = pairingUrl;
			await context.globalState.update(signedInKey, environment);
		}
	}
	const reuse = options.toSide ? {} : { reuseUrlFilter: `${serverUrl(port())}/**` };
	await vscode.commands.executeCommand('workbench.action.browser.open', { url, openToSide: options.toSide === true, ...reuse });
}

/** Shows a one-time code for another device in a terminal. The code never passes through OPX's own code. */
async function connectDevice(): Promise<void> {
	if (await ensureServer() === undefined) {
		return;
	}
	const proceed = vscode.l10n.t('Show the Code');
	const detail = vscode.l10n.t('The code is for a phone or computer in your own Tailscale network. A connected device can run commands on this computer. Do not share the code.');
	if (await vscode.window.showWarningMessage(vscode.l10n.t('Connect a device to this computer?'), { modal: true, detail }, proceed) === proceed) {
		runInTerminal(vscode.l10n.t('Connect a Device'), connectDeviceArgs, 'keepOpen', vscode.TerminalLocation.Editor).show();
	}
}

/**
 * Registers the commands.
 * @param context The extension context that owns them.
 */
export function activate(context: vscode.ExtensionContext): void {
	context.subscriptions.push(
		vscode.commands.registerCommand('opaqueAgents.open', () => openAgents(context, {})),
		vscode.commands.registerCommand('opaqueAgents.openToSide', () => openAgents(context, { toSide: true })),
		vscode.commands.registerCommand('opaqueAgents.signInAgain', () => openAgents(context, { signIn: true })),
		vscode.commands.registerCommand('opaqueAgents.connectDevice', () => connectDevice()),
	);
}
