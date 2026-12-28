import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import { findCli } from './cliPaths';
import { ConfigFolder } from './configFolder';
import { getConnectorNames } from './connectors';
import { ModelOutput, PromptRecord } from './types';
import { CLI_TIMEOUT_MS, extractCliError } from './utils';
import { resolveRoot } from './relays';

const BATON_TMP_FOLDER = path.join(os.tmpdir(), 'baton');
/** Where AGY looks for connectors in its cwd. It has no flag for them. */
const AGY_CONNECTORS_FILE = path.join(
	BATON_TMP_FOLDER,
	'.agents',
	'mcp_config.json',
);

interface RawAgyOutput {
	response: string;
	status: string;
	error?: string;
	conversation_id: string;
}

/**
 * Takes raw Gemini output and parses it into a ModelOutput object.
 * @param raw - Gemini CLI output.
 * @returns - ModelOutput object.
 */
function toModelOutput(raw: unknown): ModelOutput {
	const data = raw as RawAgyOutput;
	return {
		response: data.error ?? data.response,
		status: data.status === 'SUCCESS' ? 'SUCCESS' : 'ERROR',
		sessionId:
			data.conversation_id === '' ? undefined : data.conversation_id,
	};
}

const execFileAsync = promisify(execFile);

/**
 * Copies .connectors.json to where AGY reads it, or removes the old copy if there are no connectors.
 * Only the user can read the copy, since it can hold keys.
 * @param root - the core root.
 * @returns the connectors' names.
 */
function syncConnectors(root: string): string[] {
	const names = getConnectorNames(root);
	fs.rmSync(AGY_CONNECTORS_FILE, { force: true });
	if (names.length > 0) {
		fs.mkdirSync(path.dirname(AGY_CONNECTORS_FILE), { recursive: true });
		fs.writeFileSync(
			AGY_CONNECTORS_FILE,
			fs.readFileSync(new ConfigFolder(root).paths.connectorsFile),
			{ mode: 0o600 },
		);
	}
	return names;
}

/**
 * Settings for this call only that allow every tool of the given connectors.
 * @param names - the connectors' names.
 * @returns JSON for --settings.
 */
function toAllowSettings(names: string[]): string {
	return JSON.stringify({
		permissions: { allow: names.map((name) => `mcp(${name}/*)`) },
	});
}

/**
 * Builds CLI prompt for AGY.
 * @param prompt - user prompt (not used for the actual prompt, saved for PromptRecord).
 * @param toSend - prompt built by session, used as actual prompt.
 * @param vaultFolder - path to vault.
 * @param linkedFolders - folders that AGY has permission to modify.
 * @param sessionId - AGY session id.
 * @param signal - current state of response (used when aborting an answer).
 * @param modelId - model being used.
 * @param effort - model's effort.
 * @returns - Promise of a PromptRecord.
 */
export async function askGemini(
	prompt: string,
	toSend: string,
	vaultFolder: string,
	linkedFolders: string[],
	sessionId?: string,
	signal?: AbortSignal,
	modelId?: string,
	effort?: string,
): Promise<PromptRecord> {
	fs.mkdirSync(BATON_TMP_FOLDER, { recursive: true });
	const timestamp = new Date().toISOString();
	const root = resolveRoot(vaultFolder);
	try {
		const connectors = syncConnectors(root);
		const execList = [
			'-p',
			toSend,
			'--output-format',
			'json',
			'--add-dir',
			root,
			...linkedFolders.flatMap((folder) => ['--add-dir', folder]),
		];
		if (connectors.length > 0) {
			execList.push('--settings', toAllowSettings(connectors));
		}
		if (modelId) execList.push('--model', modelId);
		if (effort) execList.push('--effort', effort);
		if (sessionId) execList.push('--conversation', sessionId);
		const cli = await findCli('gemini');
		const { stdout } = await execFileAsync(cli.path, execList, {
			env: cli.env,
			cwd: BATON_TMP_FOLDER,
			signal,
			timeout: CLI_TIMEOUT_MS,
		});
		return {
			model: 'gemini',
			timestamp,
			prompt,
			output: toModelOutput(JSON.parse(stdout)),
		};
	} catch (error: unknown) {
		return {
			model: 'gemini',
			timestamp,
			prompt,
			output: extractCliError(error, toModelOutput),
		};
	}
}
