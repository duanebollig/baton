import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { ModelName } from './types';

/** Each model's command, and the name shown in messages. */
const CLIS: Record<ModelName, { command: string; label: string }> = {
	claude: { command: 'claude', label: 'Claude Code' },
	gemini: { command: 'agy', label: 'Antigravity (agy)' },
};

/** Common install folders, searched after the shell's PATH. */
const FALLBACK_FOLDERS = [
	path.join(os.homedir(), '.local', 'bin'),
	'/opt/homebrew/bin',
	'/usr/local/bin',
];

const SHELL_TIMEOUT_MS = 5_000;
/**
 * Printed around PATH, since a shell's startup files can print things too.
 * Starts with a symbol so the shell doesn't read it as part of the name $PATH.
 */
const MARKER = '<BATON-PATH>';

/** Paths typed in the settings; empty = find it automatically. */
export type CustomCliPaths = Record<ModelName, string>;

/** What an adapter needs to run its CLI. */
export interface Cli {
	path: string;
	env: NodeJS.ProcessEnv;
}

let customPaths: CustomCliPaths = { claude: '', gemini: '' };
let searchPath: Promise<string> | undefined;

/**
 * Sets the paths from the settings. Called on load and whenever a setting changes.
 * @param paths - the path for each model, or empty to find it automatically.
 */
export function setCustomCliPaths(paths: CustomCliPaths): void {
	customPaths = { ...paths };
}

/**
 * Asks the user's shell for its PATH. Obsidian is opened from the Dock, so its own PATH
 * misses most install folders (Homebrew, npm, nvm).
 * @returns the shell's PATH, or '' if the shell fails or takes too long.
 */
function readShellPath(): Promise<string> {
	const shell = process.env.SHELL;
	if (!shell) return Promise.resolve('');
	return new Promise((resolve) => {
		const child = execFile(
			shell,
			['-ilc', `echo "${MARKER}$PATH${MARKER}"`],
			// Interactive shells ignore the default SIGTERM.
			{ timeout: SHELL_TIMEOUT_MS, killSignal: 'SIGKILL' },
			(_error, stdout) => resolve(stdout.split(MARKER)[1] ?? ''),
		);
		child.stdin?.end();
	});
}

/** The folders to search, as a PATH string: the shell's, then Obsidian's own, then the fallbacks. The shell is only asked once. */
function getSearchPath(): Promise<string> {
	searchPath ??= readShellPath().then((shellPath) =>
		[
			...new Set([
				...shellPath.split(path.delimiter),
				...(process.env.PATH ?? '').split(path.delimiter),
				...FALLBACK_FOLDERS,
			]),
		]
			.filter(Boolean)
			.join(path.delimiter),
	);
	return searchPath;
}

/** True if the file exists and can be run. */
function isExecutable(file: string): boolean {
	try {
		fs.accessSync(file, fs.constants.X_OK);
		return fs.statSync(file).isFile();
	} catch {
		return false;
	}
}

/**
 * Finds a model's CLI: the path from the settings if there is one, otherwise the first match on the search path.
 * Throws a message meant for the user if it can't be found.
 * @param model - which model's CLI.
 * @returns its path, and an environment whose PATH also works for what the CLI starts (node, npx, git).
 */
export async function findCli(model: ModelName): Promise<Cli> {
	const { command, label } = CLIS[model];
	const folders = await getSearchPath();
	const env = { ...process.env, PATH: folders };

	const custom = customPaths[model].trim().replace(/^~(?=\/)/, os.homedir());
	if (custom) {
		if (isExecutable(custom)) return { path: custom, env };
		throw new Error(
			`The ${label} path in Baton’s settings isn’t a program that can run: ${custom}`,
		);
	}

	const found = folders
		.split(path.delimiter)
		.map((folder) => path.join(folder, command))
		.find(isExecutable);
	if (found) return { path: found, env };
	throw new Error(
		`Couldn’t find ${label}. Install it, or set its path in Settings → Baton. To find the path, run “which ${command}” in a terminal.`,
	);
}
