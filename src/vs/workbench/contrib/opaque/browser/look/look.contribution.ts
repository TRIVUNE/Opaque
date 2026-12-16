/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';

// Application settings, which an extension's `configurationDefaults` may not set, so OPX sets them here:
// Cursor's title bar has no search box in the middle (CURSOR_STUDY.md, section 3), and its pop-ups are solid (D26).
Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerDefaultConfigurations([{
	overrides: {
		'window.commandCenter': false,
		'workbench.modernUIFrostedGlass': false,
		// Flat columns with thin lines between them, as in Cursor, and as in the Agents window (user, 2026-12-16).
		'workbench.experimental.modernUI': false,
		// Copilot's own panel offers its sign-in; the title bar stays quiet.
		'chat.titleBar.signIn.enabled': false,
	}
}]);
