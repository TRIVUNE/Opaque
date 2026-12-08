/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

import { escapeXml } from './render.ts';

/**
 * Builds the webview HTML for the graph editor.
 * @param nonce The nonce used for the inline script CSP.
 * @param labels The localized texts the page shows.
 */
export function buildHtml(nonce: string, labels: { addFunction: string }): string {
	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
	<style>
		body {
			margin: 0;
			background-color: var(--vscode-editor-background);
			color: var(--vscode-editor-foreground);
			overflow: auto;
		}
		#bar {
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
		#title {
			padding: 8px 12px;
			font-family: var(--vscode-editor-font-family);
		}
		#add {
			margin-right: 12px;
			padding: 2px 10px;
			border: none;
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
			font-family: var(--vscode-font-family);
			cursor: pointer;
		}
		.crumb {
			cursor: pointer;
		}
		.crumb:hover {
			text-decoration: underline;
		}
		.box-rect {
			fill: var(--vscode-editorWidget-background);
			stroke: var(--vscode-editorWidget-border);
			rx: 4;
			ry: 4;
		}
		.box-rect.control {
			stroke: var(--vscode-charts-purple);
			stroke-dasharray: 6 3;
		}
		.box-rect.function {
			stroke: var(--vscode-charts-green);
		}
		.cord {
			fill: none;
			stroke: var(--vscode-charts-blue);
			stroke-width: 1.5;
			cursor: pointer;
		}
		.cord.selected {
			stroke: var(--vscode-focusBorder);
			stroke-width: 3;
		}
		.cord-hit {
			fill: none;
			stroke: transparent;
			stroke-width: 8;
			cursor: pointer;
		}
		.draft {
			fill: none;
			stroke: var(--vscode-charts-blue);
			stroke-width: 1.5;
			stroke-dasharray: 4 3;
			pointer-events: none;
		}
		.box.selected .box-rect {
			stroke: var(--vscode-focusBorder);
			stroke-width: 2;
		}
		.inlet {
			fill: var(--vscode-charts-blue);
			cursor: crosshair;
		}
		.outlet {
			fill: var(--vscode-charts-blue);
			cursor: crosshair;
		}
		.label {
			fill: var(--vscode-editor-foreground);
			font-family: var(--vscode-editor-font-family);
			font-size: 12px;
		}
		.port {
			fill: var(--vscode-descriptionForeground);
			font-size: 10px;
		}
		.order {
			fill: var(--vscode-descriptionForeground);
			font-size: 10px;
		}
		.exit {
			fill: var(--vscode-charts-orange);
			font-size: 10px;
		}
	</style>
</head>
<body>
	<div id="bar">
		<div id="title"></div>
		<button id="add" type="button">${escapeXml(labels.addFunction)}</button>
	</div>
	<div id="graph"></div>
	<script nonce="${nonce}">
		(function () {
			var vscodeApi = acquireVsCodeApi();
			var titleEl = document.getElementById('title');
			var graphEl = document.getElementById('graph');
			var addButton = document.getElementById('add');
			var SVG_NS = 'http://www.w3.org/2000/svg';
			// { kind: 'box', id } or { kind: 'cord', from, to, name }; null when nothing is selected.
			var selection = null;
			// The cord being dragged from an outlet: { from, name, start, svg, path }.
			var draft = null;
			// A drag ends with a click on the common ancestor; that click must not clear the selection.
			var suppressClick = false;

			function sameCord(el, cord) {
				return el.getAttribute('data-from') === String(cord.from)
					&& el.getAttribute('data-to') === String(cord.to)
					&& el.getAttribute('data-name') === cord.name;
			}

			function findSelected() {
				if (!selection) {
					return null;
				}
				if (selection.kind === 'box') {
					return graphEl.querySelector('g.box[data-id="' + selection.id + '"]');
				}
				var cords = graphEl.querySelectorAll('path.cord');
				for (var i = 0; i < cords.length; i++) {
					if (sameCord(cords[i], selection)) {
						return cords[i];
					}
				}
				return null;
			}

			// Marks the selected element again after the graph was redrawn; forgets it when it is gone.
			function paintSelection() {
				var old = graphEl.querySelectorAll('.selected');
				for (var i = 0; i < old.length; i++) {
					old[i].classList.remove('selected');
				}
				var el = findSelected();
				if (el) {
					el.classList.add('selected');
				} else {
					selection = null;
				}
			}

			function showTitle(message) {
				var names = message.path && message.path.length > 0 ? message.path : [message.title || ''];
				titleEl.textContent = '';
				for (var i = 0; i < names.length; i++) {
					if (i > 0) {
						titleEl.appendChild(document.createTextNode(' › '));
					}
					if (i < names.length - 1) {
						var crumb = document.createElement('span');
						crumb.className = 'crumb';
						crumb.setAttribute('data-depth', String(i));
						crumb.textContent = names[i];
						titleEl.appendChild(crumb);
					} else {
						titleEl.appendChild(document.createTextNode(names[i]));
					}
				}
			}

			function pointInSvg(svg, event) {
				var point = svg.createSVGPoint();
				point.x = event.clientX;
				point.y = event.clientY;
				return point.matrixTransform(svg.getScreenCTM().inverse());
			}

			function curve(start, end) {
				var bend = Math.max(40, (end.x - start.x) / 2);
				return 'M ' + start.x + ' ' + start.y + ' C ' + (start.x + bend) + ' ' + start.y + ' ' + (end.x - bend) + ' ' + end.y + ' ' + end.x + ' ' + end.y;
			}

			function onDragMove(event) {
				if (draft) {
					draft.path.setAttribute('d', curve(draft.start, pointInSvg(draft.svg, event)));
				}
			}

			function cancelDrag() {
				if (!draft) {
					return;
				}
				draft.path.remove();
				window.removeEventListener('pointermove', onDragMove);
				window.removeEventListener('pointerup', onDragEnd);
				draft = null;
			}

			function onDragEnd(event) {
				if (!draft) {
					return;
				}
				var from = draft.from;
				var name = draft.name;
				cancelDrag();
				suppressClick = true;
				var target = document.elementFromPoint(event.clientX, event.clientY);
				if (!(target instanceof Element) || !graphEl.contains(target)) {
					return;
				}
				var box = target.closest('g.box');
				if (!box || Number(box.getAttribute('data-id')) === from) {
					return;
				}
				var message = { type: 'connect', from: from, name: name, to: Number(box.getAttribute('data-id')) };
				var inlet = target.closest('circle[data-side="in"]');
				if (inlet) {
					message.inlet = inlet.getAttribute('data-name');
				}
				vscodeApi.postMessage(message);
			}

			function startDrag(outlet, event) {
				var svg = graphEl.querySelector('svg');
				if (!svg) {
					return;
				}
				var path = document.createElementNS(SVG_NS, 'path');
				path.setAttribute('class', 'draft');
				svg.appendChild(path);
				draft = {
					from: Number(outlet.getAttribute('data-box')),
					name: outlet.getAttribute('data-name'),
					start: { x: Number(outlet.getAttribute('cx')), y: Number(outlet.getAttribute('cy')) },
					svg: svg,
					path: path,
				};
				window.addEventListener('pointermove', onDragMove);
				window.addEventListener('pointerup', onDragEnd);
				onDragMove(event);
			}

			function isTyping() {
				var el = document.activeElement;
				return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
			}

			// The new function goes after the selected box, or after the highest box when no box is selected.
			function addAfter() {
				if (selection && selection.kind === 'box') {
					return selection.id;
				}
				var highest = 0;
				var boxes = graphEl.querySelectorAll('g.box');
				for (var i = 0; i < boxes.length; i++) {
					highest = Math.max(highest, Number(boxes[i].getAttribute('data-id')));
				}
				return highest;
			}

			function addFunction() {
				vscodeApi.postMessage({ type: 'add', after: addAfter() });
			}

			window.addEventListener('message', function (event) {
				var message = event.data;
				if (!message || typeof message !== 'object') {
					return;
				}
				if (message.type === 'graph') {
					cancelDrag();
					showTitle(message);
					graphEl.innerHTML = message.svg || '';
					paintSelection();
				} else if (message.type === 'message') {
					cancelDrag();
					graphEl.innerHTML = '';
					titleEl.textContent = message.text || '';
					paintSelection();
				}
			});

			graphEl.addEventListener('pointerdown', function (event) {
				suppressClick = false;
				var outlet = event.target instanceof Element ? event.target.closest('circle[data-side="out"]') : null;
				if (!outlet || event.button !== 0) {
					return;
				}
				event.preventDefault();
				startDrag(outlet, event);
			});

			graphEl.addEventListener('click', function (event) {
				if (suppressClick) {
					suppressClick = false;
					return;
				}
				var target = event.target;
				if (!(target instanceof Element) || target.closest('circle[data-side]')) {
					return;
				}
				var cord = target.closest('[data-from]');
				var box = target.closest('g.box');
				if (cord) {
					selection = {
						kind: 'cord',
						from: Number(cord.getAttribute('data-from')),
						to: Number(cord.getAttribute('data-to')),
						name: cord.getAttribute('data-name'),
					};
				} else if (box) {
					selection = { kind: 'box', id: Number(box.getAttribute('data-id')) };
				} else {
					selection = null;
				}
				paintSelection();
			});

			graphEl.addEventListener('dblclick', function (event) {
				var target = event.target;
				if (!(target instanceof Element) || target.closest('circle[data-side]')) {
					return;
				}
				var box = target.closest('g.box');
				if (box) {
					vscodeApi.postMessage({ type: 'open', box: Number(box.getAttribute('data-id')), reveal: event.altKey });
				}
			});

			titleEl.addEventListener('click', function (event) {
				var target = event.target;
				var crumb = target instanceof Element ? target.closest('[data-depth]') : null;
				if (crumb) {
					vscodeApi.postMessage({ type: 'back', depth: Number(crumb.getAttribute('data-depth')) });
				}
			});

			addButton.addEventListener('click', addFunction);

			document.addEventListener('keydown', function (event) {
				if (event.key === 'Escape') {
					cancelDrag();
					return;
				}
				if (isTyping()) {
					return;
				}
				if ((event.key === 'Delete' || event.key === 'Backspace') && selection) {
					event.preventDefault();
					if (selection.kind === 'cord') {
						vscodeApi.postMessage({ type: 'deleteCord', from: selection.from, to: selection.to, name: selection.name });
					} else if (selection.id !== 0) {
						vscodeApi.postMessage({ type: 'deleteBox', box: selection.id });
					} else {
						return;
					}
					selection = null;
					paintSelection();
				} else if ((event.key === 'n' || event.key === 'N') && !event.ctrlKey && !event.metaKey && !event.altKey) {
					addFunction();
				}
			});
		})();
	</script>
</body>
</html>`;
}
