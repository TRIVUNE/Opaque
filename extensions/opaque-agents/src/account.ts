/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** The signed-in Claude Code account. */
export interface Account {
	readonly email?: string;
	readonly plan?: string;
}

const plans: Readonly<Record<string, string>> = {
	claude_pro: 'Claude Pro',
	claude_max: 'Claude Max',
	claude_team: 'Claude Team',
	claude_enterprise: 'Claude Enterprise',
};

/** Parses a `.claude.json` text for account facts. */
export function parseAccount(text: string): Account | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	if (typeof value !== 'object' || value === null) {
		return undefined;
	}
	const oauth = (value as Record<string, unknown>)['oauthAccount'];
	if (typeof oauth !== 'object' || oauth === null) {
		return undefined;
	}
	const record = oauth as Record<string, unknown>;
	const email = typeof record['emailAddress'] === 'string' ? record['emailAddress'] : undefined;
	const plan = typeof record['organizationType'] === 'string' ? plans[record['organizationType']] : undefined;
	if (email === undefined && plan === undefined) {
		return undefined;
	}
	return { email, plan };
}
