/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/** Kinds of statement that leave the current place early. */
export type ExitKind = 'return' | 'throw' | 'break' | 'continue';

/** One box in the graph: a statement of the function, or the function's parameters (id 0). */
export interface Box {
	id: number;          // order in the code: 0 = parameters, then 1, 2, 3... per statement
	label: string;
	text?: string;       // what the box shows when it is longer than the label: the first line, or for a call box the call as written (72 characters at most, cut with '…')
	full?: string;       // set only when `text` was cut: the whole first line, the box's tooltip
	start: number;       // character offset of the statement in the source
	end: number;
	inlets: string[];    // variable names this box reads, in first-seen order, no duplicates
	outlets: string[];   // variable names this box writes, in first-seen order, no duplicates
	kind?: 'control' | 'function' | 'binding' | 'folder'; // set only on a control box, a function box, a binding box (where, let ... in) or a workspace folder box
	branches?: Branch[]; // the control box's branches, the function's body or the binding's definitions, one inner graph each
	exit?: ExitKind;     // set only on a statement box that leaves early
	exits?: ExitKind[];  // set only on a control box: the exit kinds of everything inside it
	leaves?: true;       // set on a statement box that leaves the function or loop (return, throw...), wherever it is: it has no value to name
	noValue?: true;      // set on a statement box that holds no value to name (import, pass, global, using...)
	done?: true;         // set only on a plan item that is ticked (- [x])
	file?: string;       // set only on a workspace file box: its path from the workspace folder, with '/'
	purpose?: string;    // set only on a workspace box: one line saying what the file or folder is for (its tooltip)
	callee?: string;     // set only on a call box: the inlet that names what it calls (the function, or the receiver root of a method call)
}

/** One branch of a control box: its name and the graph of its statements. */
export interface Branch {
	name: string;
	graph: Graph;
}

/** A cord carries one variable from the box that last wrote it to a box that reads it. */
export interface Cord {
	from: number;
	to: number;
	name: string;
	toPort?: string;     // the inlet the cord enters, when it is not named like the cord (a repository cord enters at the sender's label)
	count?: number;      // set only when the cord stands for several imports (more than 1)
	typeOnly?: true;     // set when everything the cord stands for is used only as a type: it is drawn only when lit
	order?: number;      // set only on a call cord of a caller with 2 or more callees: 1, 2, 3... in the order the calls run
	expected?: string;   // set only on a cord that carries a text into a number parameter, or a number into a text one, of a function in the same file: the parameter's type
}

/** The graph of one function: its boxes and the cords between them. */
export interface Graph {
	name: string;        // the function's name
	boxes: Box[];
	cords: Cord[];
	types?: Record<string, string>;  // set only on a function graph: the written type of each variable declared in it, in normal form (see types.ts)
	script?: true;       // set only on the graph of a file's top-level statements (ADR 0002): the pane shows it read-only
}
