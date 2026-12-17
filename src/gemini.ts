import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import { ModelOutput, PromptRecord } from './types';
import { CLI_TIMEOUT_MS, extractCliError } from './utils';
import { resolveRoot } from './relays';

const AGY_CLI_PATH = path.join(os.homedir(), '.local', 'bin', 'agy');
const BATON_TMP_FOLDER = path.join(os.tmpdir(), 'baton');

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
	try {
		const execList = [
			'-p',
			toSend,
			'--output-format',
			'json',
			'--add-dir',
			resolveRoot(vaultFolder),
			...linkedFolders.flatMap((folder) => ['--add-dir', folder]),
		];
		if (modelId) execList.push('--model', modelId);
		if (effort) execList.push('--effort', effort);
		if (sessionId) execList.push('--conversation', sessionId);
		const { stdout } = await execFileAsync(AGY_CLI_PATH, execList, {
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
