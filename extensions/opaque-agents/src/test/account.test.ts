/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAccount } from '../account.ts';

test('parseAccount reads email and known plans', () => {
	assert.deepEqual(parseAccount(JSON.stringify({ oauthAccount: { emailAddress: 'alice@example.com', organizationType: 'claude_pro' } })), { email: 'alice@example.com', plan: 'Claude Pro' });
	assert.deepEqual(parseAccount(JSON.stringify({ oauthAccount: { emailAddress: 'alice@example.com', organizationType: 'claude_max' } })), { email: 'alice@example.com', plan: 'Claude Max' });
	assert.deepEqual(parseAccount(JSON.stringify({ oauthAccount: { emailAddress: 'alice@example.com', organizationType: 'claude_team' } })), { email: 'alice@example.com', plan: 'Claude Team' });
	assert.deepEqual(parseAccount(JSON.stringify({ oauthAccount: { emailAddress: 'alice@example.com', organizationType: 'claude_enterprise' } })), { email: 'alice@example.com', plan: 'Claude Enterprise' });
});

test('parseAccount keeps email when plan is unknown', () => {
	assert.deepEqual(parseAccount(JSON.stringify({ oauthAccount: { emailAddress: 'alice@example.com', organizationType: 'other' } })), { email: 'alice@example.com', plan: undefined });
});

test('parseAccount reads plan without email', () => {
	assert.deepEqual(parseAccount(JSON.stringify({ oauthAccount: { organizationType: 'claude_max' } })), { email: undefined, plan: 'Claude Max' });
});

test('parseAccount returns undefined for missing data or wrong JSON', () => {
	assert.equal(parseAccount(JSON.stringify({ oauthAccount: {} })), undefined);
	assert.equal(parseAccount(JSON.stringify({ oauthAccount: { organizationType: 'other' } })), undefined);
	assert.equal(parseAccount(JSON.stringify({})), undefined);
	assert.equal(parseAccount('not json'), undefined);
});
