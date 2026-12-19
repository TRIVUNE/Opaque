/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { DeferredPromise, raceTimeout } from '../../../../../base/common/async.js';
import { Codicon } from '../../../../../base/common/codicons.js';
import { Disposable, DisposableStore } from '../../../../../base/common/lifecycle.js';
import { Event } from '../../../../../base/common/event.js';
import { win32 } from '../../../../../base/common/path.js';
import { isWindows } from '../../../../../base/common/platform.js';
import { ThemeIcon } from '../../../../../base/common/themables.js';
import { URI } from '../../../../../base/common/uri.js';
import { generateUuid } from '../../../../../base/common/uuid.js';
import { FileAccess } from '../../../../../base/common/network.js';
import { localize, localize2 } from '../../../../../nls.js';
import { Action2, registerAction2 } from '../../../../../platform/actions/common/actions.js';
import { ICommandService } from '../../../../../platform/commands/common/commands.js';
import { ConfigurationTarget, IConfigurationService } from '../../../../../platform/configuration/common/configuration.js';
import { ConfigurationScope, Extensions as ConfigurationExtensions, IConfigurationRegistry } from '../../../../../platform/configuration/common/configurationRegistry.js';
import { IDialogService } from '../../../../../platform/dialogs/common/dialogs.js';
import { IQuickInputButton, IQuickInputService, IQuickPickItem, IQuickPickSeparator } from '../../../../../platform/quickinput/common/quickInput.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../../common/contributions.js';
import { IStatusbarEntryAccessor, IStatusbarService, StatusbarAlignment } from '../../../../services/statusbar/browser/statusbar.js';
import { IFileService } from '../../../../../platform/files/common/files.js';
import { IContextKeyService } from '../../../../../platform/contextkey/common/contextkey.js';
import { InstantiationType, registerSingleton } from '../../../../../platform/instantiation/common/extensions.js';
import { IInstantiationService, ServicesAccessor } from '../../../../../platform/instantiation/common/instantiation.js';
import { ILogService } from '../../../../../platform/log/common/log.js';
import { Registry } from '../../../../../platform/registry/common/platform.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../../platform/storage/common/storage.js';
import { ITerminalBackend, IShellLaunchConfig, ITerminalProcessOptions } from '../../../../../platform/terminal/common/terminal.js';
import { ITerminalInstance, ITerminalInstanceService, ITerminalService } from '../../../terminal/browser/terminal.js';
import { TerminalInstanceService } from '../../../terminal/browser/terminalInstanceService.js';
import { INativeWorkbenchEnvironmentService } from '../../../../services/environment/electron-browser/environmentService.js';
import { ILifecycleService } from '../../../../services/lifecycle/common/lifecycle.js';
import { aliveEnvironment, AliveLaunch, aliveShellLaunchConfig, aliveTerminalName, attachKillArgs, attachListArgs, attachQuitArgs, formatMemory, KeptShell, parseKeptList, ServerPlace, staysAlive, terminalServerPlace } from '../../common/terminal/aliveTerminal.js';

const attachTimeoutMs = 5000;
const keepAliveSetting = 'opaque.terminals.keepAlive';
const showKeptCommand = 'opaque.terminals.showKept';
const toggleKeepAliveCommand = 'opaque.terminals.toggleKeepAlive';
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
	private _findLocalAttach: (() => Promise<AttachProgram | undefined>) | undefined;
	private readonly _backendRegistered = new DeferredPromise<void>();

	constructor(
		@IInstantiationService instantiationService: IInstantiationService,
		@IContextKeyService contextKeyService: IContextKeyService,
		@INativeWorkbenchEnvironmentService private readonly _nativeEnvironment: INativeWorkbenchEnvironmentService,
		@IFileService private readonly _fileService: IFileService,
		@ILogService private readonly _logService: ILogService,
		@IStorageService private readonly _storageService: IStorageService,
		@ILifecycleService private readonly _lifecycleService: ILifecycleService,
		@IConfigurationService private readonly _configurationService: IConfigurationService,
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
		this._findLocalAttach = () => this._findAttach(backend);
		this._backendRegistered.complete();
		// The shells still live in the terminal server when VS Code's terminal process restarts: attach to them again, do not kill them.
		this._register(backend.onPtyHostRestart(() => this._started.clear()));
		backend.createProcess = (config, cwd, cols, rows, unicodeVersion, env, options, shouldPersist) =>
			this._createProcess(backend, create, [config, cwd, cols, rows, unicodeVersion, env, options, shouldPersist]);
	}

	private async _createProcess(backend: ITerminalBackend, create: CreateProcess, args: Parameters<CreateProcess>): ReturnType<CreateProcess> {
		const [config, cwd, cols, rows, unicodeVersion, env, options, shouldPersist] = args;
		const nonce = options.shellIntegration.nonce;
		const attach = await this._findAttach(backend);
		const keepAlive = this._configurationService.getValue<boolean>(keepAliveSetting) !== false;
		if (attach === undefined || !staysAlive(config, { isWindows, attachPath: attach.path, shouldPersist, nonce, keepAlive })) {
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

	async hasAttachProgram(): Promise<boolean> {
		await this._backendRegistered.p;
		return (await this._findLocalAttach?.()) !== undefined;
	}

	keptNames(): string[] {
		return this._storageService.keys(StorageScope.APPLICATION, StorageTarget.MACHINE)
			.filter(key => key.startsWith(storageKeyPrefix))
			.map(key => key.slice(storageKeyPrefix.length));
	}

	isKept(name: string): boolean {
		return this._isOurs(name);
	}

	async listKept(): Promise<KeptShell[] | undefined> {
		const attach = await this._findLocalAttach?.();
		if (attach === undefined || this._runAttach === undefined) {
			return undefined;
		}
		const listFile = URI.file(win32.join(attach.place.stateDir, `list-${generateUuid()}.json`));
		try {
			await this._runAttach(attachListArgs(attach.place, listFile.fsPath));
			return parseKeptList((await this._fileService.readFile(listFile)).value.toString());
		} catch (error) {
			this._logService.warn('Listing the kept terminals failed', error);
			return undefined;
		} finally {
			await this._fileService.del(listFile).catch(() => undefined);
		}
	}

	async stopKept(name: string): Promise<void> {
		this._forget(name);
		await this._kill(name);
	}

	async stopAllKept(): Promise<void> {
		const attach = await this._findLocalAttach?.();
		if (attach !== undefined) {
			await this._runAttach?.(attachQuitArgs(attach.place));
		}
		for (const name of this.keptNames()) {
			this._forget(name);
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

Registry.as<IConfigurationRegistry>(ConfigurationExtensions.Configuration).registerConfiguration({
	id: 'opaque.terminals',
	order: 100,
	title: localize('opaque.terminals.title', "Opaque Terminals"),
	type: 'object',
	properties: {
		[keepAliveSetting]: {
			type: 'boolean',
			default: true,
			scope: ConfigurationScope.APPLICATION,
			description: localize('opaque.terminals.keepAlive', "Keep normal terminals alive in Opaque's terminal server, so they outlive Opaque. Off: new terminals end with Opaque."),
		}
	}
});

/** The terminal instance service of Opaque's desktop window is always ours: this file registers it over VS Code's own. */
function aliveService(accessor: ServicesAccessor): AliveTerminalInstanceService {
	return accessor.get(ITerminalInstanceService) as AliveTerminalInstanceService;
}

function isKeepAliveOn(configurationService: IConfigurationService): boolean {
	return configurationService.getValue<boolean>(keepAliveSetting) !== false;
}

function setKeepAlive(configurationService: IConfigurationService, value: boolean): Promise<void> {
	return configurationService.updateValue(keepAliveSetting, value, ConfigurationTarget.USER);
}

function findOwnInstance(terminalService: ITerminalService, name: string): ITerminalInstance | undefined {
	return terminalService.instances.find(instance => aliveTerminalName(instance.shellIntegrationNonce) === name);
}

async function endAllKept(service: AliveTerminalInstanceService, terminalService: ITerminalService): Promise<void> {
	for (const instance of [...terminalService.instances]) {
		if (service.isKept(aliveTerminalName(instance.shellIntegrationNonce))) {
			instance.dispose();
		}
	}
	await service.stopAllKept();
}

class KeptTerminalsStatus extends Disposable implements IWorkbenchContribution {

	static readonly ID = 'workbench.contrib.opaqueKeptTerminalsStatus';

	private _entry: IStatusbarEntryAccessor | undefined;

	constructor(
		@ITerminalInstanceService private readonly _terminalInstanceService: ITerminalInstanceService,
		@IStatusbarService private readonly _statusbarService: IStatusbarService,
		@IStorageService private readonly _storageService: IStorageService,
		@IConfigurationService private readonly _configurationService: IConfigurationService,
	) {
		super();
		if (isWindows) {
			void this._showWhenAttachProgramFound();
		}
	}

	private async _showWhenAttachProgramFound(): Promise<void> {
		const service = this._terminalInstanceService as AliveTerminalInstanceService;
		if (!await service.hasAttachProgram() || this._store.isDisposed) {
			return;
		}
		this._entry = this._register(this._statusbarService.addEntry(this._entryFor(service), 'opaque.keptTerminals', StatusbarAlignment.RIGHT, 100));
		this._register(this._storageService.onDidChangeValue(StorageScope.APPLICATION, undefined, this._store)(event => {
			if (event.key?.startsWith(storageKeyPrefix)) {
				this._refresh(service);
			}
		}));
		this._register(this._configurationService.onDidChangeConfiguration(event => {
			if (event.affectsConfiguration(keepAliveSetting)) {
				this._refresh(service);
			}
		}));
	}

	private _refresh(service: AliveTerminalInstanceService): void {
		this._entry?.update(this._entryFor(service));
	}

	private _entryFor(service: AliveTerminalInstanceService) {
		const text = isKeepAliveOn(this._configurationService)
			? localize('opaque.terminals.statusOn', "{0} Kept: {1}", '$(server-process)', service.keptNames().length)
			: localize('opaque.terminals.statusOff', "{0} Kept: Off", '$(circle-slash)');
		return {
			name: localize('opaque.terminals.statusName', "Kept Terminals"),
			text,
			ariaLabel: text,
			tooltip: localize('opaque.terminals.statusTooltip', "Terminals kept alive in Opaque's terminal server, including those of closed projects. They outlive Opaque. Click to see and stop them."),
			command: showKeptCommand,
		};
	}
}

registerWorkbenchContribution2(KeptTerminalsStatus.ID, KeptTerminalsStatus, WorkbenchPhase.AfterRestored);

interface KeptItem extends IQuickPickItem {
	readonly shell?: KeptShell;
	readonly action?: 'stopAll' | 'toggle';
}

const stopButton: IQuickInputButton = {
	iconClass: ThemeIcon.asClassName(Codicon.trash),
	tooltip: localize('opaque.terminals.stop', "Stop"),
	alwaysVisible: true,
};

function shellItem(shell: KeptShell, terminalService: ITerminalService): KeptItem {
	const ownTitle = findOwnInstance(terminalService, shell.name)?.title;
	return {
		label: ownTitle ?? (win32.basename(shell.cwd) || shell.name),
		description: shell.cwd,
		detail: formatMemory(shell.memoryBytes),
		buttons: [stopButton],
		shell,
	};
}

function pickerItems(shells: readonly KeptShell[], terminalService: ITerminalService, keepAliveOn: boolean): Array<KeptItem | IQuickPickSeparator> {
	const toggleLabel = keepAliveOn
		? localize('opaque.terminals.turnOff', "Turn Off Kept Terminals")
		: localize('opaque.terminals.turnOn', "Turn On Kept Terminals");
	const actions: KeptItem[] = [{ label: toggleLabel, action: 'toggle' }];
	if (shells.length > 0) {
		actions.unshift({ label: localize('opaque.terminals.stopAll', "Stop All Kept Terminals"), action: 'stopAll' });
	}
	return [...shells.map(shell => shellItem(shell, terminalService)), { type: 'separator' }, ...actions];
}

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: showKeptCommand,
			title: localize2('opaque.terminals.showKept', "Show Kept Terminals"),
			category: localize2('opaque.terminals.category', "Terminal"),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const service = aliveService(accessor);
		const terminalService = accessor.get(ITerminalService);
		const configurationService = accessor.get(IConfigurationService);
		const commandService = accessor.get(ICommandService);
		const picker = accessor.get(IQuickInputService).createQuickPick<KeptItem>({ useSeparators: true });
		const store = new DisposableStore();
		store.add(picker);
		store.add(picker.onDidHide(() => store.dispose()));

		picker.busy = true;
		picker.placeholder = localize('opaque.terminals.loading', "Reading the kept terminals...");
		picker.show();
		let shells = await service.listKept();
		picker.busy = false;
		picker.placeholder = shells === undefined
			? localize('opaque.terminals.listFailed', "The list of kept terminals could not be read")
			: shells.length === 0
				? localize('opaque.terminals.none', "No kept terminals")
				: localize('opaque.terminals.pick', "Kept terminals. Use the button to stop one");
		const showItems = () => {
			picker.items = pickerItems(shells ?? [], terminalService, isKeepAliveOn(configurationService));
		};
		showItems();

		store.add(picker.onDidTriggerItemButton(async ({ item }) => {
			const name = item.shell?.name;
			if (name === undefined) {
				return;
			}
			const own = findOwnInstance(terminalService, name);
			if (own && service.isKept(name)) {
				own.dispose();
			} else {
				await service.stopKept(name);
			}
			shells = shells?.filter(shell => shell.name !== name);
			showItems();
		}));
		store.add(picker.onDidAccept(async () => {
			const action = picker.selectedItems[0]?.action;
			if (action === undefined) {
				return;
			}
			picker.hide();
			if (action === 'stopAll') {
				await endAllKept(service, terminalService);
			} else {
				await commandService.executeCommand(toggleKeepAliveCommand);
			}
		}));
	}
});

registerAction2(class extends Action2 {
	constructor() {
		super({
			id: toggleKeepAliveCommand,
			title: localize2('opaque.terminals.toggleKeepAlive', "Toggle Kept Terminals"),
			category: localize2('opaque.terminals.category', "Terminal"),
			f1: true,
		});
	}

	async run(accessor: ServicesAccessor): Promise<void> {
		const service = aliveService(accessor);
		const terminalService = accessor.get(ITerminalService);
		const configurationService = accessor.get(IConfigurationService);
		const dialogService = accessor.get(IDialogService);

		if (!isKeepAliveOn(configurationService)) {
			await setKeepAlive(configurationService, true);
			return;
		}
		const keptCount = service.keptNames().length;
		if (keptCount === 0) {
			await setKeepAlive(configurationService, false);
			return;
		}
		const { result } = await dialogService.prompt<'end' | 'keep'>({
			type: 'question',
			message: localize('opaque.terminals.offMessage', "{0} kept terminals are running. End them now?", keptCount),
			buttons: [
				{ label: localize('opaque.terminals.endNow', "End Them Now"), run: () => 'end' },
				{ label: localize('opaque.terminals.keepUntilClosed', "Keep Until Closed"), run: () => 'keep' },
			],
			cancelButton: true,
		});
		if (result === undefined) {
			return;
		}
		if (result === 'end') {
			await endAllKept(service, terminalService);
		}
		await setKeepAlive(configurationService, false);
	}
});
