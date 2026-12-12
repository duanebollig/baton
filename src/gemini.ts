import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import { ModelOutput, PromptRecord } from './types';
import { CLI_TIMEOUT_MS, extractCliError } from './utils';
import { resolveRoot } from './relays';

const AGY = path.join(os.homedir(), '.local', 'bin', 'agy');
const BATON_TMP_FOLDER = path.join(os.tmpdir(), 'baton');

interface RawAgyOutput {
	response: string;
	status: string;
	error?: string;
	conversation_id: string;
}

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
		const { stdout } = await execFileAsync(AGY, execList, {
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
