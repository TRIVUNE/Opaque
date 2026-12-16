/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

// What OPX knows about T3 Code's command line and address. No vscode and no process in this file.

/** A program and its arguments, ready to start without building a command line from text. */
export interface Invocation {
	readonly file: string;
	readonly args: readonly string[];
}

/** Where a command's window stays open after the command ends, so its output can be read. */
export type AfterExit = 'close' | 'keepOpen';

/**
 * T3 Code's address on this computer. It is never another computer's address.
 * @param port The port it listens on.
 */
export function serverUrl(port: number): string {
	return `http://127.0.0.1:${port}`;
}

/**
 * How to run the installed `t3` command. npm installs it as a `.cmd` file on Windows, which only cmd.exe can start.
 * @param platform The operating system.
 * @param args Fixed arguments of T3 Code, never text a user typed.
 * @param afterExit Whether the terminal stays open when the command ends.
 */
export function t3Invocation(platform: NodeJS.Platform, args: readonly string[], afterExit: AfterExit = 'close'): Invocation {
	if (platform === 'win32') {
		return { file: 'cmd.exe', args: ['/d', afterExit === 'keepOpen' ? '/k' : '/c', 't3', ...args] };
	}
	if (afterExit === 'keepOpen') {
		return { file: '/bin/sh', args: ['-c', 't3 "$@"; exec "${SHELL:-/bin/sh}"', 't3', ...args] };
	}
	return { file: 't3', args };
}

/**
 * The arguments that start T3 Code for this computer only.
 * @param port The port it listens on.
 */
export function serveArgs(port: number): readonly string[] {
	return ['serve', '--host', '127.0.0.1', '--port', String(port)];
}

/**
 * The arguments that make a one-time sign-in address for OPX's own tab.
 * @param port The port T3 Code listens on.
 */
export function pairingArgs(port: number): readonly string[] {
	return ['auth', 'pairing', 'create', '--label', 'OPX', '--ttl', '5m', '--base-url', serverUrl(port), '--json'];
}

/** The arguments that show a one-time code for another of the user's Tailscale devices. */
export const connectDeviceArgs: readonly string[] = ['pair', '--tailscale'];

/**
 * The environment T3 Code starts with: no usage data, and no API keys, so agents use the signed-in plans.
 * `null` removes a variable.
 */
export const serverEnvironment: Readonly<Record<string, string | null>> = {
	T3CODE_TELEMETRY_ENABLED: 'false',
	ANTHROPIC_API_KEY: null,
	ANTHROPIC_AUTH_TOKEN: null,
	OPENAI_API_KEY: null,
};

function parseObject(text: string): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(text);
		return typeof value === 'object' && value !== null ? value as Record<string, unknown> : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Reads what T3 Code says about itself. Returns its id, or undefined when something else answers on the port.
 * @param text The body of `/.well-known/t3/environment`.
 */
export function readEnvironmentId(text: string): string | undefined {
	const descriptor = parseObject(text);
	const isT3Code = typeof descriptor?.serverVersion === 'string' && typeof descriptor.environmentId === 'string' && descriptor.environmentId.length > 0;
	return isT3Code ? descriptor.environmentId as string : undefined;
}

/**
 * Reads the one-time sign-in address that T3 Code printed. An address of any other server is refused.
 * @param output What the command printed.
 * @param port The port T3 Code listens on.
 */
export function readPairingUrl(output: string, port: number): string | undefined {
	const pairUrl = parseObject(output)?.pairUrl;
	return typeof pairUrl === 'string' && pairUrl.startsWith(`${serverUrl(port)}/pair#`) ? pairUrl : undefined;
}
