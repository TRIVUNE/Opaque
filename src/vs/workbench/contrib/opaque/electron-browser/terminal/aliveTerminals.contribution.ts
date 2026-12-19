/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { raceTimeout } from '../../../../../base/common/async.js';
import { DisposableStore } from '../../../../../base/common/lifecycle.js';
import { Event } from '../../../../../base/common/event.js';
import { win32 } from '../../../../../base/common/path.js';
import { isWindows } from '../../../../../base/common/platform.js';
import { URI } from '../../../../../base/common/uri.js';
import { FileAccess } from '../../../../../base/common/network.js';
import { Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { IInstantiationService } from '../../../../../platform/instantiation/common/instantiation.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { ITerminalBackend, IShellLaunchConfig, ITerminalProcessOptions } from '../../../../../platform/terminal/common/terminal.js';
import { ITerminalInstance, ITerminalInstanceService } from '../../../terminal/browser/terminal.js';
import { TerminalInstanceService } from '../../../terminal/browser/terminalInstanceService.js';
import { INativeWorkbenchEnvironmentService } from '../../../../services/environment/electron-browser/environmentService.js';
import { ILifecycleService } from '../../../../services/lifecycle/common/lifecycle.js';
import { aliveEnvironment, AliveLaunch, aliveShellLaunchConfig, aliveTerminalName, attachKillArgs, ServerPlace, staysAlive, terminalServerPlace } from '../../common/terminal/aliveTerminal.js';

const attachTimeoutMs = 5000;
/** Marks a terminal as ours until its shell ends. The value is the shell's program. */
const storageKeyPrefix = 'opaque.aliveTerminal.';
/** The options of a hidden helper process: no shell integration. */
const hiddenOptions: ITerminalProcessOptions = {
	shellIntegration: { enabled: false, suggestEnabled: false, nonce: '' },
	windowsUseConptyDll: false,
	environmentVariableCollections: undefined,
	workspaceFolder: undefined,
	isScreenReaderOptimized: false,
};

/** Our attach program and where the terminal server it uses lives. */
interface AttachProgram {
	readonly path: string;
	readonly place: ServerPlace;
}

type CreateProcess = ITerminalBackend['createProcess'];

/**
 * Starts the normal terminals of the local backend in our terminal server, so their shells outlive Opaque. Killing a terminal ends its shell.
 * The window cannot start programs itself, so the attach program with `--kill` runs as a hidden process through the backend.
 */
export class AliveTerminalInstanceService extends TerminalInstanceService {
	private readonly _started = new Set<string>();
	/** Runs the attach program with arguments as a hidden process and waits for it to end. Set with the local backend. */
	private _runAttach: ((args: string[]) => Promise<void>) | undefined;
	private _attach: Promise<AttachProgram | undefined> | undefined;

	constructor(
		@IInstantiationService instantiationService: IInstantiationService,
		@IContextKeyService contextKeyService: IContextKeyService,
		@INativeWorkbenchEnvironmentService private readonly _nativeEnvironment: INativeWorkbenchEnvironmentService,
		@IFileService private readonly _fileService: IFileService,
		@ILogService private readonly _logService: ILogService,
		@IStorageService private readonly _storageService: IStorageService,
		@ILifecycleService private readonly _lifecycleService: ILifecycleService,
	) {
		super(instantiationService, contextKeyService, _nativeEnvironment);
		this._register(this.onDidCreateInstance(instance => this._watch(instance)));
	}

	override didRegisterBackend(backend: ITerminalBackend): void {
		if (backend.remoteAuthority === undefined) {
			this._replaceCreateProcess(backend);
		}
		super.didRegisterBackend(backend);
	}

	private _replaceCreateProcess(backend: ITerminalBackend): void {
		const original = backend.createProcess;
		const create: CreateProcess = (...args) => original.call(backend, ...args);
		this._runAttach = args => this._runHidden(backend, create, args);
		// The shells still live in the terminal server when VS Code's terminal process restarts: attach to them again, do not kill them.
		this._register(backend.onPtyHostRestart(() => this._started.clear()));
		backend.createProcess = (config, cwd, cols, rows, unicodeVersion, env, options, shouldPersist) =>
			this._createProcess(backend, create, [config, cwd, cols, rows, unicodeVersion, env, options, shouldPersist]);
	}

	private async _createProcess(backend: ITerminalBackend, create: CreateProcess, args: Parameters<CreateProcess>): ReturnType<CreateProcess> {
		const [config, cwd, cols, rows, unicodeVersion, env, options, shouldPersist] = args;
		const nonce = options.shellIntegration.nonce;
		const attach = await this._findAttach(backend);
		if (attach === undefined || !staysAlive(config, { isWindows, attachPath: attach.path, shouldPersist, nonce })) {
			return create(...args);
		}
		const launch = this._launchFor(config, options, attach, aliveTerminalName(nonce));
		const isRelaunch = this._started.has(launch.name);
		this._started.add(launch.name);
		this._storageService.store(storageKeyPrefix + launch.name, config.executable, StorageScope.APPLICATION, StorageTarget.MACHINE);
		const process = await create(aliveShellLaunchConfig(config, launch), cwd, cols, rows, unicodeVersion, aliveEnvironment(env, config, launch), options, shouldPersist);
		if (isRelaunch) {
			// The old shell ends only now: the terminal listens to the new process already, so it does not close with the old one.
			const start = process.start;
			process.start = async () => {
				await this._runAttach?.(attachKillArgs(attach.place, launch.name));
				return start.call(process);
			};
		}
		return process;
	}

	private _launchFor(config: IShellLaunchConfig, options: ITerminalProcessOptions, attach: AttachProgram, name: string): AliveLaunch {
		const useScripts = options.shellIntegration.enabled && !config.ignoreShellIntegration;
		return {
			attachPath: attach.path,
			name,
			execPath: this._nativeEnvironment.execPath,
			serverScript: win32.join(this._nativeEnvironment.builtinExtensionsPath, 'opaque-agents', 'dist', 'terminalServer.js'),
			place: attach.place,
			scriptsFolder: useScripts ? FileAccess.asFileUri('vs/workbench/contrib/terminal/common/scripts').fsPath : undefined,
		};
	}

	/** Our attach program and the place of the server. Not found: the terminals stay VS Code's own. */
	private _findAttach(backend: ITerminalBackend): Promise<AttachProgram | undefined> {
		this._attach ??= this._locateAttach(backend);
		return this._attach;
	}

	private async _locateAttach(backend: ITerminalBackend): Promise<AttachProgram | undefined> {
		if (!isWindows) {
			return undefined;
		}
		const place = terminalServerPlace(await backend.getEnvironment(), this._nativeEnvironment.isBuilt);
		const path = win32.join(this._nativeEnvironment.builtinExtensionsPath, 'opaque-agents', 'dist', 'opaque-attach.exe');
		if (place !== undefined && await this._fileService.exists(URI.file(path))) {
			return { path, place };
		}
		this._logService.info('The attach program or the user environment was not found, so terminals are not kept alive.');
		return undefined;
	}

	private _watch(instance: ITerminalInstance): void {
		const store = new DisposableStore();
		store.add(Event.once(instance.onDisposed)(() => store.dispose()));
		store.add(instance.onWillDispose(() => this._killIfOurs(instance)));
		// An exit without a code is VS Code letting go of the terminal, for example as Opaque closes: the shell still runs.
		store.add(instance.onExit(code => code !== undefined && this._forget(this._nameOf(instance))));
		if (instance.shellLaunchConfig.attachPersistentProcess) {
			this._restore(instance);
		}
	}

	/** Called as the terminal goes: only a terminal still attached is killed, not one that was detached or whose window closes. */
	private _killIfOurs(instance: ITerminalInstance): void {
		const name = this._nameOf(instance);
		if (!instance.shouldPersist || this._lifecycleService.willShutdown || !this._isOurs(name)) {
			return;
		}
		this._forget(name);
		this._kill(name).catch(error => this._logService.warn(`Killing terminal ${name} failed`, error));
	}

	private async _kill(name: string): Promise<void> {
		const attach = await this._attach;
		if (attach !== undefined) {
			await this._runAttach?.(attachKillArgs(attach.place, name));
		}
	}

	private async _runHidden(backend: ITerminalBackend, create: CreateProcess, args: string[]): Promise<void> {
		const attach = await this._findAttach(backend);
		if (attach === undefined) {
			return;
		}
		const store = new DisposableStore();
		try {
			const config: IShellLaunchConfig = { executable: attach.path, args, hideFromUser: true };
			const process = await create(config, win32.dirname(attach.path), 80, 30, '11', await backend.getEnvironment(), hiddenOptions, false);
			const exited = new Promise<void>(resolve => store.add(process.onProcessExit(() => resolve())));
			await process.start();
			await raceTimeout(exited, attachTimeoutMs);
		} finally {
			store.dispose();
		}
	}

	private _nameOf(instance: ITerminalInstance): string {
		return aliveTerminalName(instance.shellIntegrationNonce);
	}

	private _isOurs(name: string): boolean {
		return this._storageService.get(storageKeyPrefix + name, StorageScope.APPLICATION) !== undefined;
	}

	private _forget(name: string): void {
		this._started.delete(name);
		this._storageService.remove(storageKeyPrefix + name, StorageScope.APPLICATION);
	}

	/**
	 * A terminal that was alive before this window opened. VS Code does not save its shell and would take the default
	 * one for it, with that one's name and completions.
	 */
	private _restore(instance: ITerminalInstance): void {
		const name = this._nameOf(instance);
		const executable = this._storageService.get(storageKeyPrefix + name, StorageScope.APPLICATION);
		if (executable !== undefined) {
			this._started.add(name);
			instance.shellLaunchConfig.executable = executable;
		}
	}
}

registerSingleton(ITerminalInstanceService, AliveTerminalInstanceService, InstantiationType.Delayed);

Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerDefaultConfigurations([{
	overrides: {
		'terminal.integrated.persistentSessionReviveProcess': 'onExitAndWindowClose',
	}
}]);
