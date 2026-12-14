/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { Disposable } from '../../../../../base/common/lifecycle.js';
import { FileAccess } from '../../../../../base/common/network.js';
import { Proxied } from '../../../../../base/common/worker/webWorker.js';
import { WebWorkerDescriptor } from '../../../../../platform/webWorker/browser/webWorkerDescriptor.js';
import { IWebWorkerService } from '../../../../../platform/webWorker/browser/webWorkerService.js';
import { FileParts } from '../../common/graph/fileParts.js';
import type { IImportWorker, ImportWorkerSetup } from './importWorker.js';

/** The most workers started: each one holds its own Tree-sitter and grammars. */
const MAX_WORKERS = 3;
/** The cores left to the window and the file reads. */
const CORES_KEPT = 2;

/** A few workers that read files with Tree-sitter, so the window thread stays free. They start with the first file. */
export class ImportWorkers extends Disposable {

	private _ready: Promise<Proxied<IImportWorker>[]> | undefined;
	private _next = 0;

	constructor(
		private readonly _webWorkerService: IWebWorkerService,
		private readonly _setup: () => Promise<ImportWorkerSetup>,
	) {
		super();
	}

	/** Parses `text` in the next worker. Rejects when the workers cannot start or no grammar for the language loads. */
	async read(text: string, languageId: string, fileName: string): Promise<FileParts | undefined> {
		const workers = await (this._ready ??= this._start());
		return workers[this._next++ % workers.length].$read(text, languageId, fileName);
	}

	private async _start(): Promise<Proxied<IImportWorker>[]> {
		const count = Math.max(1, Math.min(MAX_WORKERS, navigator.hardwareConcurrency - CORES_KEPT));
		const descriptor = new WebWorkerDescriptor({ esmModuleLocation: FileAccess.asBrowserUri('vs/workbench/contrib/opaque/browser/graph/importWorkerMain.js'), label: 'OpaqueImportWorker' });
		const workers = Array.from({ length: count }, () => this._register(this._webWorkerService.createWorkerClient<IImportWorker>(descriptor)).proxy);
		const setup = await this._setup();
		await Promise.all(workers.map(worker => worker.$setup(setup)));
		return workers;
	}
}
