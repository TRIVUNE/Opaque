/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Trivune. All rights reserved.
 *--------------------------------------------------------------------------------------------*/

/*
 * opaque-attach.exe: shows one terminal of the terminal server (server.ts) in the console it runs in. VS Code runs it as
 * the "shell" of a kept terminal, so VS Code's own terminal draws the shell that lives in the server.
 *
 *   opaque-attach --pipe <name> --state <dir> --name <terminal> --history <lines> --node <Opaque.exe> --server <terminalServer.js>
 *   opaque-attach --pipe <name> --state <dir> --kill <terminal>
 *   opaque-attach --pipe <name> --state <dir> --list --out <file>
 *   opaque-attach --pipe <name> --state <dir> --quit
 *
 * Attach: connects to the server (and starts it when none runs), sends a Hello with this program's folder and
 * environment (the variable OPAQUE_TERMINAL_START says which shell to start), then copies keys to the server and the
 * shell's output to the console until the shell ends. Every key goes to the shell: closing Opaque is the detach.
 * Exit code: the shell's, else 0 or 1.
 * Kill: asks the server to end the terminal. Nothing to do when no server runs.
 * List: asks the server for its terminals with folder and memory and writes the reply, unchanged, to <file> (a .tmp file
 * first, then a rename). With no server it writes {"terminals":[]}. Exit code 0 when the file was written, else 1.
 * Quit: asks the server to end, with all its terminals, and waits for its reply. Nothing to do when no server runs.
 * List and Quit never start a server and print nothing.
 *
 * Trust: the key is sent only to the process that server.json names as the pipe's owner. server.json lies in the
 * user's own folder, so another account cannot write it; a program that took the pipe name first is refused.
 * Frames: [type u8][length u32 little endian][payload], as in protocol.ts.
 */

#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

enum FrameType { FrameHello = 1, FrameInput = 2, FrameResize = 3, FrameScreen = 4, FrameOutput = 5, FrameExit = 6, FrameControl = 7, FrameControlReply = 8 };

enum {
	HeaderBytes = 5,
	/* The server never sends more in one frame (maxFrameBytes in protocol.ts). */
	MaxFrameBytes = 16 * 1024 * 1024,
	KeyChars = 64,
	ConnectTimeoutMs = 10000,
	ServerFileTimeoutMs = 3000,
	ResizePollMs = 20,
};

/* A growing byte buffer. Running out of memory ends the program. */
typedef struct Buffer {
	char *bytes;
	size_t length;
	size_t capacity;
} Buffer;

/* The command line, read once. */
typedef struct Options {
	const wchar_t *pipe;
	const wchar_t *state;
	const wchar_t *name;
	const wchar_t *kill;
	const wchar_t *out;
	BOOL list;
	BOOL quit;
	const wchar_t *node;
	const wchar_t *server;
	int history;
} Options;

static HANDLE gPipe = INVALID_HANDLE_VALUE;
static HANDLE gIn, gOut, gWriteEvent;
static CRITICAL_SECTION gWriteLock;
static BOOL gHaveConsole;
static BOOL gSilent;
static DWORD gOldInMode, gOldOutMode;
static UINT gOldInCodePage, gOldOutCodePage;

/* ---------- Ending ---------- */

static void restoreConsole(void) {
	if (gHaveConsole) {
		SetConsoleMode(gIn, gOldInMode);
		SetConsoleMode(gOut, gOldOutMode);
		SetConsoleCP(gOldInCodePage);
		SetConsoleOutputCP(gOldOutCodePage);
	}
}

static __declspec(noreturn) void finish(int code) {
	restoreConsole();
	ExitProcess((UINT)code);
}

/* Writes all bytes to the console (or to stdout when it is a pipe). */
static void writeOut(const char *bytes, DWORD length) {
	DWORD offset = 0, written;
	while (!gSilent && offset < length) {
		if (!WriteFile(gOut, bytes + offset, length - offset, &written, NULL) || written == 0) {
			return;
		}
		offset += written;
	}
}

/* Shows a message on its own line and ends. */
static __declspec(noreturn) void fail(const char *message) {
	writeOut("\r\n", 2);
	writeOut(message, (DWORD)strlen(message));
	writeOut("\r\n", 2);
	finish(1);
}

/* ---------- Buffer and JSON ---------- */

static void bufferAdd(Buffer *buffer, const void *bytes, size_t length) {
	if (buffer->length + length > buffer->capacity) {
		size_t capacity = (buffer->length + length) * 2 + 64;
		char *grown = (char *)realloc(buffer->bytes, capacity);
		if (grown == NULL) {
			fail("opaque-attach: out of memory.");
		}
		buffer->bytes = grown;
		buffer->capacity = capacity;
	}
	memcpy(buffer->bytes + buffer->length, bytes, length);
	buffer->length += length;
}

static void bufferAddText(Buffer *buffer, const char *text) {
	bufferAdd(buffer, text, strlen(text));
}

static void bufferAddNumber(Buffer *buffer, long value) {
	char digits[24];
	int length = snprintf(digits, sizeof digits, "%ld", value);
	bufferAdd(buffer, digits, (size_t)length);
}

/* Adds UTF-16 text as a quoted JSON string in UTF-8. A lone surrogate becomes U+FFFD. */
static void bufferAddJsonString(Buffer *buffer, const wchar_t *text, int textLength) {
	static const char hex[] = "0123456789abcdef";
	int utf8Length = textLength == 0 ? 0 : WideCharToMultiByte(CP_UTF8, 0, text, textLength, NULL, 0, NULL, NULL);
	char *utf8 = (char *)malloc((size_t)utf8Length + 1);
	int i;
	if (utf8 == NULL) {
		fail("opaque-attach: out of memory.");
	}
	if (utf8Length > 0) {
		WideCharToMultiByte(CP_UTF8, 0, text, textLength, utf8, utf8Length, NULL, NULL);
	}
	bufferAdd(buffer, "\"", 1);
	for (i = 0; i < utf8Length; i++) {
		unsigned char c = (unsigned char)utf8[i];
		if (c == '"' || c == '\\') {
			char escaped[2] = { '\\', (char)c };
			bufferAdd(buffer, escaped, 2);
		} else if (c < 0x20) {
			char escaped[6] = { '\\', 'u', '0', '0', hex[c >> 4], hex[c & 15] };
			bufferAdd(buffer, escaped, 6);
		} else {
			bufferAdd(buffer, &utf8[i], 1);
		}
	}
	bufferAdd(buffer, "\"", 1);
	free(utf8);
}

static void bufferAddJsonText(Buffer *buffer, const wchar_t *text) {
	bufferAddJsonString(buffer, text, (int)wcslen(text));
}

/* ---------- Pipe ---------- */

/* Writes all bytes to the pipe. Callers hold gWriteLock. */
static BOOL pipeWrite(const void *bytes, DWORD length) {
	OVERLAPPED overlapped = { 0 };
	DWORD done = 0;
	overlapped.hEvent = gWriteEvent;
	if (!WriteFile(gPipe, bytes, length, NULL, &overlapped) && GetLastError() != ERROR_IO_PENDING) {
		return FALSE;
	}
	return GetOverlappedResult(gPipe, &overlapped, &done, TRUE) && done == length;
}

/* Sends one frame. Threads may call it at the same time. */
static void sendFrame(BYTE type, const void *payload, DWORD length) {
	BYTE header[HeaderBytes];
	BOOL sent;
	header[0] = type;
	memcpy(header + 1, &length, 4);
	EnterCriticalSection(&gWriteLock);
	sent = pipeWrite(header, HeaderBytes) && (length == 0 || pipeWrite(payload, length));
	LeaveCriticalSection(&gWriteLock);
	if (!sent) {
		fail("[The terminal server closed the connection.]");
	}
}

/* Reads exactly one frame. Returns FALSE when the pipe closed. The caller frees *payload. */
static BOOL readFrame(HANDLE readEvent, BYTE *type, char **payload, DWORD *length) {
	static Buffer pending;
	static size_t start;
	BYTE chunk[65536];
	for (;;) {
		size_t available = pending.length - start;
		if (available >= HeaderBytes) {
			DWORD frameLength;
			memcpy(&frameLength, pending.bytes + start + 1, 4);
			if (frameLength > MaxFrameBytes) {
				fail("[The terminal server sent a frame that is too long.]");
			}
			if (available >= HeaderBytes + (size_t)frameLength) {
				*type = (BYTE)pending.bytes[start];
				*length = frameLength;
				*payload = (char *)malloc((size_t)frameLength + 1);
				if (*payload == NULL) {
					fail("opaque-attach: out of memory.");
				}
				memcpy(*payload, pending.bytes + start + HeaderBytes, frameLength);
				(*payload)[frameLength] = '\0';
				start += HeaderBytes + frameLength;
				return TRUE;
			}
		}
		/* Drop what was read before reading more, so the buffer holds at most one frame and a chunk. */
		if (available > 0) {
			memmove(pending.bytes, pending.bytes + start, available);
		}
		pending.length = available;
		start = 0;
		{
			OVERLAPPED overlapped = { 0 };
			DWORD read = 0;
			overlapped.hEvent = readEvent;
			if (!ReadFile(gPipe, chunk, sizeof chunk, NULL, &overlapped) && GetLastError() != ERROR_IO_PENDING) {
				return FALSE;
			}
			if (!GetOverlappedResult(gPipe, &overlapped, &read, TRUE) || read == 0) {
				return FALSE;
			}
			bufferAdd(&pending, chunk, read);
		}
	}
}

/* ---------- Server ---------- */

/* Creates a folder and its parents. */
static void createFolders(const wchar_t *path) {
	wchar_t partial[MAX_PATH];
	size_t i, length = wcslen(path);
	if (length >= MAX_PATH) {
		return;
	}
	for (i = 1; i <= length; i++) {
		if (path[i] == L'\\' || path[i] == L'/' || path[i] == L'\0') {
			wmemcpy(partial, path, i);
			partial[i] = L'\0';
			CreateDirectoryW(partial, NULL);
		}
	}
}

/* Whether an environment entry ("NAME=value") has this name, ignoring case as Windows does. */
static BOOL entryNamed(const wchar_t *entry, const wchar_t *name) {
	size_t length = wcslen(name);
	return _wcsnicmp(entry, name, length) == 0 && entry[length] == L'=';
}

/*
 * Starts the server with no console and outside this console's job, so it outlives VS Code's terminal and Opaque.
 * Its stdio must be valid: Electron run as Node attaches to its parent's console when it is not (Chromium's
 * RouteStdioToConsole), and a process attached to the ConPTY is ended with it. Input is NUL; output and errors are
 * appended to server.log in the state folder, so a server that fails to start says why. Only these two are inherited.
 * A second server that loses the race for the pipe exits by itself (code 3), before it writes server.json.
 */
static void startServer(const Options *options) {
	static const wchar_t runAsNode[] = L"ELECTRON_RUN_AS_NODE=1";
	wchar_t *environment = GetEnvironmentStringsW();
	Buffer block = { 0 };
	Buffer command = { 0 };
	const wchar_t *entry;
	const wchar_t *parts[] = { L"\"", options->node, L"\" \"", options->server, L"\" --pipe \"", options->pipe, L"\" --state \"", options->state, L"\"" };
	SECURITY_ATTRIBUTES inheritable = { sizeof inheritable, NULL, TRUE };
	HANDLE nul, log, inherited[2];
	wchar_t logPath[MAX_PATH];
	STARTUPINFOEXW startup = { 0 };
	SIZE_T listSize = 0;
	PROCESS_INFORMATION process;
	DWORD flags = CREATE_UNICODE_ENVIRONMENT | DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | EXTENDED_STARTUPINFO_PRESENT;
	size_t i;
	BOOL started;

	for (entry = environment; *entry != L'\0'; entry += wcslen(entry) + 1) {
		if (!entryNamed(entry, L"ELECTRON_RUN_AS_NODE") && !entryNamed(entry, L"OPAQUE_TERMINAL_START")) {
			bufferAdd(&block, entry, (wcslen(entry) + 1) * sizeof(wchar_t));
		}
	}
	FreeEnvironmentStringsW(environment);
	bufferAdd(&block, runAsNode, sizeof runAsNode);
	bufferAdd(&block, L"\0", sizeof(wchar_t));

	for (i = 0; i < sizeof parts / sizeof parts[0]; i++) {
		bufferAdd(&command, parts[i], wcslen(parts[i]) * sizeof(wchar_t));
	}
	bufferAdd(&command, L"\0", sizeof(wchar_t));

	createFolders(options->state);
	if (swprintf(logPath, MAX_PATH, L"%ls\\server.log", options->state) < 0) {
		fail("[Opaque could not start the terminal server: the state folder path is too long.]");
	}
	nul = CreateFileW(L"NUL", GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, &inheritable, OPEN_EXISTING, 0, NULL);
	log = CreateFileW(logPath, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, &inheritable, OPEN_ALWAYS, 0, NULL);
	if (nul == INVALID_HANDLE_VALUE || log == INVALID_HANDLE_VALUE) {
		fail("[Opaque could not start the terminal server: it cannot write its log.]");
	}
	inherited[0] = nul;
	inherited[1] = log;
	InitializeProcThreadAttributeList(NULL, 1, 0, &listSize);
	startup.lpAttributeList = (LPPROC_THREAD_ATTRIBUTE_LIST)malloc(listSize);
	if (startup.lpAttributeList == NULL || !InitializeProcThreadAttributeList(startup.lpAttributeList, 1, 0, &listSize)
		|| !UpdateProcThreadAttribute(startup.lpAttributeList, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, inherited, sizeof inherited, NULL, NULL)) {
		fail("[Opaque could not start the terminal server.]");
	}
	startup.StartupInfo.cb = sizeof startup;
	startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
	startup.StartupInfo.hStdInput = nul;
	startup.StartupInfo.hStdOutput = log;
	startup.StartupInfo.hStdError = log;

	started = CreateProcessW(NULL, (wchar_t *)command.bytes, NULL, NULL, TRUE, flags | CREATE_BREAKAWAY_FROM_JOB, block.bytes, options->state, &startup.StartupInfo, &process);
	if (!started && GetLastError() == ERROR_ACCESS_DENIED) {
		/* The job does not allow breaking away; the server is still detached from the console. */
		started = CreateProcessW(NULL, (wchar_t *)command.bytes, NULL, NULL, TRUE, flags, block.bytes, options->state, &startup.StartupInfo, &process);
	}
	DeleteProcThreadAttributeList(startup.lpAttributeList);
	free(startup.lpAttributeList);
	CloseHandle(nul);
	CloseHandle(log);
	free(block.bytes);
	free(command.bytes);
	if (!started) {
		fail("[Opaque could not start the terminal server.]");
	}
	CloseHandle(process.hThread);
	CloseHandle(process.hProcess);
}

/* Opens the pipe. Starts the server once when it is missing and mayStart is set. INVALID_HANDLE_VALUE: no server. */
static HANDLE connectServer(const Options *options, const wchar_t *pipePath, BOOL mayStart) {
	ULONGLONG deadline = GetTickCount64() + ConnectTimeoutMs;
	BOOL startedServer = FALSE;
	/* SECURITY_IDENTIFICATION: the pipe's owner may learn who we are, but cannot act as us. */
	DWORD flags = FILE_FLAG_OVERLAPPED | SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION;
	while (GetTickCount64() < deadline) {
		HANDLE pipe = CreateFileW(pipePath, GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, flags, NULL);
		DWORD error;
		if (pipe != INVALID_HANDLE_VALUE) {
			return pipe;
		}
		error = GetLastError();
		if (error == ERROR_PIPE_BUSY) {
			WaitNamedPipeW(pipePath, 200);
			continue;
		}
		if (error == ERROR_FILE_NOT_FOUND && !mayStart) {
			return INVALID_HANDLE_VALUE;
		}
		if (error == ERROR_FILE_NOT_FOUND && !startedServer) {
			startServer(options);
			startedServer = TRUE;
		}
		Sleep(20);
	}
	fail("[The terminal server did not answer in 10 seconds. Its reason is in server.log in its state folder.]");
}

/* Reads key and pid from server.json, which server.ts writes as {"pipe":...,"key":"<64 hex>","pid":<n>}. */
static BOOL readServerFile(const wchar_t *state, char key[KeyChars + 1], DWORD *pid) {
	wchar_t path[MAX_PATH];
	char text[4096];
	DWORD length = 0;
	const char *found;
	HANDLE file;
	int i;
	if (swprintf(path, MAX_PATH, L"%ls\\server.json", state) < 0) {
		return FALSE;
	}
	file = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
	if (file == INVALID_HANDLE_VALUE) {
		return FALSE;
	}
	ReadFile(file, text, sizeof text - 1, &length, NULL);
	CloseHandle(file);
	text[length] = '\0';

	found = strstr(text, "\"key\":\"");
	if (found == NULL) {
		return FALSE;
	}
	found += 7;
	for (i = 0; i < KeyChars; i++) {
		char c = found[i];
		if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) {
			return FALSE;
		}
		key[i] = c;
	}
	key[KeyChars] = '\0';
	if (found[KeyChars] != '"') {
		return FALSE;
	}
	found = strstr(text, "\"pid\":");
	if (found == NULL) {
		return FALSE;
	}
	*pid = strtoul(found + 6, NULL, 10);
	return *pid != 0;
}

/*
 * Gets the key, after checking that the pipe's owner is the server that server.json names. A new server rewrites
 * server.json just after it listens, so a stale file is read again for a while before the pipe is refused.
 */
static void requireTrustedServer(const Options *options, char key[KeyChars + 1]) {
	ULONG owner = 0;
	ULONGLONG deadline = GetTickCount64() + ServerFileTimeoutMs;
	if (!GetNamedPipeServerProcessId(gPipe, &owner)) {
		fail("[Opaque could not tell which program owns the terminal pipe.]");
	}
	while (GetTickCount64() < deadline) {
		DWORD pid = 0;
		if (readServerFile(options->state, key, &pid) && pid == owner) {
			return;
		}
		Sleep(50);
	}
	fail("[The terminal pipe belongs to a program that is not Opaque's terminal server.]");
}

/* ---------- Console ---------- */

static void setUpConsole(void) {
	gIn = GetStdHandle(STD_INPUT_HANDLE);
	gOut = GetStdHandle(STD_OUTPUT_HANDLE);
	if (GetConsoleMode(gIn, &gOldInMode) && GetConsoleMode(gOut, &gOldOutMode)) {
		gHaveConsole = TRUE;
		gOldInCodePage = GetConsoleCP();
		gOldOutCodePage = GetConsoleOutputCP();
		SetConsoleCP(CP_UTF8);
		SetConsoleOutputCP(CP_UTF8);
		/* Raw keys as VT sequences; Ctrl+C is a key for the shell, not a signal for us. */
		SetConsoleMode(gIn, ENABLE_VIRTUAL_TERMINAL_INPUT);
		SetConsoleMode(gOut, ENABLE_PROCESSED_OUTPUT | ENABLE_VIRTUAL_TERMINAL_PROCESSING | DISABLE_NEWLINE_AUTO_RETURN);
	}
	SetConsoleCtrlHandler(NULL, TRUE);
}

static void consoleSize(int *cols, int *rows) {
	CONSOLE_SCREEN_BUFFER_INFO info;
	*cols = 80;
	*rows = 24;
	if (GetConsoleScreenBufferInfo(gOut, &info)) {
		*cols = info.srWindow.Right - info.srWindow.Left + 1;
		*rows = info.srWindow.Bottom - info.srWindow.Top + 1;
	}
}

/* Polls the size: a resize event would be read, and lost, by the key thread. */
static DWORD WINAPI resizeThread(LPVOID unused) {
	int lastCols, lastRows, cols, rows;
	(void)unused;
	consoleSize(&lastCols, &lastRows);
	for (;;) {
		Sleep(ResizePollMs);
		consoleSize(&cols, &rows);
		if (cols != lastCols || rows != lastRows) {
			char json[64];
			int length = snprintf(json, sizeof json, "{\"cols\":%d,\"rows\":%d}", cols, rows);
			lastCols = cols;
			lastRows = rows;
			sendFrame(FrameResize, json, (DWORD)length);
		}
	}
}

/*
 * Copies keys to the server. A console is read as UTF-16 and sent as UTF-8 (ReadFile on a UTF-8 console loses
 * non-ASCII keys on some Windows versions); a high surrogate waits for its pair. Anything else is read as bytes.
 */
static DWORD WINAPI keyThread(LPVOID unused) {
	(void)unused;
	if (gHaveConsole) {
		wchar_t keys[2048 + 1];
		DWORD held = 0;
		for (;;) {
			DWORD read = 0, total, send;
			char utf8[sizeof keys * 2];
			int length;
			if (!ReadConsoleW(gIn, keys + held, 2048 - held, &read, NULL) || read == 0) {
				break;
			}
			total = held + read;
			send = total;
			held = 0;
			if (IS_HIGH_SURROGATE(keys[total - 1])) {
				send = total - 1;
				held = 1;
			}
			length = send == 0 ? 0 : WideCharToMultiByte(CP_UTF8, 0, keys, (int)send, utf8, (int)sizeof utf8, NULL, NULL);
			if (length > 0) {
				sendFrame(FrameInput, utf8, (DWORD)length);
			}
			if (held) {
				keys[0] = keys[total - 1];
			}
		}
	} else {
		char bytes[4096];
		DWORD read = 0;
		for (;;) {
			if (!ReadFile(gIn, bytes, sizeof bytes, &read, NULL) || read == 0) {
				break;
			}
			sendFrame(FrameInput, bytes, read);
		}
	}
	finish(0);
}

/*
 * Shows the shell's output, without CSI ?9001h/l: that would turn on win32-input-mode in the outer ConPTY, which
 * would then send us keys in a form the shell's ConPTY reads again. A sequence cut between frames is held.
 */
static void showOutput(const char *bytes, DWORD length) {
	static const char prefix[] = "\x1b[?9001";
	static int matched;
	enum { PrefixLength = sizeof prefix - 1 };
	Buffer shown = { 0 };
	DWORD i;
	for (i = 0; i < length; i++) {
		char c = bytes[i];
		if (matched == PrefixLength) {
			matched = 0;
			if (c == 'h' || c == 'l') {
				continue;
			}
			bufferAdd(&shown, prefix, PrefixLength);
		}
		if (c == prefix[matched]) {
			matched++;
			continue;
		}
		if (matched > 0) {
			bufferAdd(&shown, prefix, (size_t)matched);
			matched = 0;
			if (c == prefix[0]) {
				matched = 1;
				continue;
			}
		}
		bufferAdd(&shown, &c, 1);
	}
	if (shown.length > 0) {
		writeOut(shown.bytes, (DWORD)shown.length);
	}
	free(shown.bytes);
}

/* Reads a whole number that follows "field": in a JSON text, or returns fallback. */
static long jsonNumber(const char *json, const char *field, long fallback) {
	const char *found = strstr(json, field);
	return found == NULL ? fallback : strtol(found + strlen(field), NULL, 10);
}

/* ---------- Modes ---------- */

static void sendHello(const Options *options, const char *key) {
	Buffer hello = { 0 };
	wchar_t cwd[32768];
	wchar_t *environment = GetEnvironmentStringsW();
	const wchar_t *entry;
	BOOL first = TRUE;
	int cols, rows;
	DWORD cwdLength = GetCurrentDirectoryW(32768, cwd);

	consoleSize(&cols, &rows);
	bufferAddText(&hello, "{\"key\":\"");
	bufferAddText(&hello, key);
	bufferAddText(&hello, "\",\"name\":");
	bufferAddJsonText(&hello, options->name);
	bufferAddText(&hello, ",\"cols\":");
	bufferAddNumber(&hello, cols);
	bufferAddText(&hello, ",\"rows\":");
	bufferAddNumber(&hello, rows);
	bufferAddText(&hello, ",\"history\":");
	bufferAddNumber(&hello, options->history);
	bufferAddText(&hello, ",\"create\":{\"cwd\":");
	bufferAddJsonString(&hello, cwd, cwdLength > 0 && cwdLength < 32768 ? (int)cwdLength : 0);
	bufferAddText(&hello, ",\"env\":{");
	for (entry = environment; *entry != L'\0'; entry += wcslen(entry) + 1) {
		/* Entries such as "=C:=C:\..." keep the folder of each drive; they are not variables. */
		const wchar_t *equals = entry[0] == L'=' ? NULL : wcschr(entry, L'=');
		if (equals == NULL) {
			continue;
		}
		if (!first) {
			bufferAdd(&hello, ",", 1);
		}
		first = FALSE;
		bufferAddJsonString(&hello, entry, (int)(equals - entry));
		bufferAdd(&hello, ":", 1);
		bufferAddJsonText(&hello, equals + 1);
	}
	FreeEnvironmentStringsW(environment);
	bufferAddText(&hello, "}}}");
	sendFrame(FrameHello, hello.bytes, (DWORD)hello.length);
	free(hello.bytes);
}

/* Shows the terminal until the shell ends, another window takes it, or the server goes. */
static void runAttach(const Options *options, const char *key) {
	HANDLE readEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
	HANDLE thread;
	BYTE type;
	char *payload;
	DWORD length;

	sendHello(options, key);
	thread = CreateThread(NULL, 0, keyThread, NULL, 0, NULL);
	CloseHandle(thread);
	thread = CreateThread(NULL, 0, resizeThread, NULL, 0, NULL);
	CloseHandle(thread);

	while (readFrame(readEvent, &type, &payload, &length)) {
		if (type == FrameScreen) {
			static const char reset[] = "\x1b[?1049l\x1b[0m\x1b[H\x1b[2J";
			showOutput(reset, sizeof reset - 1);
			showOutput(payload, length);
		} else if (type == FrameOutput) {
			showOutput(payload, length);
		} else if (type == FrameExit) {
			if (strstr(payload, "\"exited\"") != NULL) {
				finish((int)jsonNumber(payload, "\"code\":", 0));
			}
			if (strstr(payload, "\"taken\"") != NULL) {
				static const char shownElsewhere[] = "\r\n[This terminal is shown in another window.]\r\n";
				writeOut(shownElsewhere, sizeof shownElsewhere - 1);
				finish(0);
			}
			fail("[The terminal server has no terminal by this name.]");
		}
		free(payload);
	}
	fail("[The terminal server closed the connection.]");
}

/* Asks the server to end the terminal and waits for its reply. */
static void runKill(const Options *options, const char *key) {
	HANDLE readEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
	Buffer request = { 0 };
	BYTE type;
	char *payload;
	DWORD length;

	bufferAddText(&request, "{\"key\":\"");
	bufferAddText(&request, key);
	bufferAddText(&request, "\",\"op\":\"kill\",\"name\":");
	bufferAddJsonText(&request, options->kill);
	bufferAddText(&request, "}");
	sendFrame(FrameControl, request.bytes, (DWORD)request.length);
	free(request.bytes);
	if (readFrame(readEvent, &type, &payload, &length) && type == FrameControlReply) {
		finish(strstr(payload, "\"error\"") == NULL ? 0 : 1);
	}
	finish(1);
}

/* Sends one control request, {"key":..., <fields>}, and returns the payload of the reply, or NULL when none came. The caller frees it. */
static char *askServer(const char *key, const char *fields) {
	HANDLE readEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
	Buffer request = { 0 };
	BYTE type;
	char *payload;
	DWORD length;

	bufferAddText(&request, "{\"key\":\"");
	bufferAddText(&request, key);
	bufferAddText(&request, "\",");
	bufferAddText(&request, fields);
	bufferAddText(&request, "}");
	sendFrame(FrameControl, request.bytes, (DWORD)request.length);
	free(request.bytes);
	if (readFrame(readEvent, &type, &payload, &length) && type == FrameControlReply) {
		return payload;
	}
	return NULL;
}

/* Writes the bytes to <path>.tmp, then renames it over <path>, so a reader never sees half a file. */
static BOOL writeFileAtomically(const wchar_t *path, const char *bytes, DWORD length) {
	wchar_t temporary[32768];
	HANDLE file;
	DWORD written = 0;
	BOOL isWritten;

	if (swprintf(temporary, 32768, L"%ls.tmp", path) < 0) {
		return FALSE;
	}
	file = CreateFileW(temporary, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
	if (file == INVALID_HANDLE_VALUE) {
		return FALSE;
	}
	isWritten = WriteFile(file, bytes, length, &written, NULL) && written == length;
	CloseHandle(file);
	if (!isWritten || !MoveFileExW(temporary, path, MOVEFILE_REPLACE_EXISTING)) {
		DeleteFileW(temporary);
		return FALSE;
	}
	return TRUE;
}

/* Writes the server's list of terminals to the output file. With no server (key is NULL) the list is empty. */
static void runList(const Options *options, const char *key) {
	static const char emptyList[] = "{\"terminals\":[]}";
	char *reply = key == NULL ? NULL : askServer(key, "\"op\":\"list\",\"details\":true");
	BOOL isWritten;

	if (key == NULL) {
		isWritten = writeFileAtomically(options->out, emptyList, sizeof emptyList - 1);
	} else {
		isWritten = reply != NULL && strstr(reply, "\"error\"") == NULL && writeFileAtomically(options->out, reply, (DWORD)strlen(reply));
	}
	finish(isWritten ? 0 : 1);
}

/* Asks the server to end and waits for its reply. */
static void runQuit(const char *key) {
	finish(askServer(key, "\"op\":\"quit\"") != NULL ? 0 : 1);
}

/* ---------- Start ---------- */

static BOOL hasFlag(int argc, wchar_t **argv, const wchar_t *flag) {
	int i;
	for (i = 1; i < argc; i++) {
		if (wcscmp(argv[i], flag) == 0) {
			return TRUE;
		}
	}
	return FALSE;
}

static const wchar_t *argumentAfter(int argc, wchar_t **argv, const wchar_t *flag) {
	int i;
	for (i = 1; i + 1 < argc; i++) {
		if (wcscmp(argv[i], flag) == 0) {
			return argv[i + 1];
		}
	}
	return NULL;
}

int wmain(int argc, wchar_t **argv) {
	Options options = { 0 };
	const wchar_t *history = argumentAfter(argc, argv, L"--history");
	wchar_t pipePath[300];
	char key[KeyChars + 1];

	options.pipe = argumentAfter(argc, argv, L"--pipe");
	options.state = argumentAfter(argc, argv, L"--state");
	options.name = argumentAfter(argc, argv, L"--name");
	options.kill = argumentAfter(argc, argv, L"--kill");
	options.out = argumentAfter(argc, argv, L"--out");
	options.list = hasFlag(argc, argv, L"--list");
	options.quit = hasFlag(argc, argv, L"--quit");
	options.node = argumentAfter(argc, argv, L"--node");
	options.server = argumentAfter(argc, argv, L"--server");
	options.history = history == NULL ? 0 : _wtoi(history);

	gOut = GetStdHandle(STD_OUTPUT_HANDLE);
	gSilent = options.list || options.quit;
	if (options.pipe == NULL || options.state == NULL || wcschr(options.pipe, L'\\') != NULL
		|| (options.list && options.out == NULL)
		|| (options.kill == NULL && !options.list && !options.quit && (options.name == NULL || options.node == NULL || options.server == NULL))) {
		fail("usage: opaque-attach --pipe <name> --state <dir> (--name <terminal> --history <lines> --node <exe> --server <js> | --kill <terminal> | --list --out <file> | --quit)");
	}
	if (swprintf(pipePath, 300, L"\\\\.\\pipe\\%ls", options.pipe) < 0) {
		fail("opaque-attach: the pipe name is too long.");
	}

	InitializeCriticalSection(&gWriteLock);
	gWriteEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
	gPipe = connectServer(&options, pipePath, options.kill == NULL && !options.list && !options.quit);
	if (gPipe == INVALID_HANDLE_VALUE) {
		if (options.list) {
			runList(&options, NULL);
		}
		/* Kill or quit with no server: there is nothing to end. */
		finish(0);
	}
	requireTrustedServer(&options, key);
	if (options.list) {
		runList(&options, key);
	}
	if (options.quit) {
		runQuit(key);
	}
	if (options.kill != NULL) {
		runKill(&options, key);
	}
	setUpConsole();
	runAttach(&options, key);
}
