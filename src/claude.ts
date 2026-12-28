import { execFile } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import { ConfigFolder } from './configFolder';
import { getConnectorNames } from './connectors';
import { ModelOutput, PromptRecord } from './types';
import { CLI_TIMEOUT_MS, extractCliError } from './utils';
import { resolveRoot } from './relays';

const CLAUDE_CLI_PATH = path.join(os.homedir(), '.local', 'bin', 'claude');
const ALLOWED_TOOLS = [
	'WebSearch',
	'WebFetch',
	'Bash(git *)',
	'Bash(python3 *)',
	'Bash(make *)',
];

/**
 * Keeps the user's own Claude Code setup (CLAUDE.md, memory, settings, skills, MCP servers) out of Baton.
 * Used instead of --safe-mode, which also blocks --mcp-config.
 */
const CLEAN_START_FLAGS = [
	'--setting-sources',
	'',
	'--strict-mcp-config',
	'--disable-slash-commands',
	'--settings',
	'{"autoMemoryEnabled":false}',
];

interface RawClaudeOutput {
	result: string;
	is_error: boolean;
	session_id: string;
}

/**
 * Takes raw Claude output and parses it into a ModelOutput object.
 * @param raw - Claude CLI output.
 * @returns - ModelOutput object.
 */
function toModelOutput(raw: unknown): ModelOutput {
	const data = raw as RawClaudeOutput;
	const isOk = !data.is_error;
	return {
		response: data.result,
		status: isOk ? 'SUCCESS' : 'ERROR',
		sessionId: data.session_id,
	};
}

const execFileAsync = promisify(execFile);

/**
 * Builds CLI prompt for Claude.
 * @param prompt - user prompt (not used for the actual prompt, saved for PromptRecord).
 * @param toSend - prompt built by session, used as actual prompt.
 * @param vaultFolder - path to vault.
 * @param linkedFolders - folders that Claude has permission to modify.
 * @param sessionId - Claude session id.
 * @param signal - current state of response (used when aborting an answer).
 * @param modelId - model being used.
 * @param effort - model's effort.
 * @returns - Promise of a PromptRecord.
 */
export async function askClaude(
	prompt: string,
	toSend: string,
	vaultFolder: string,
	linkedFolders: string[],
	sessionId?: string,
	signal?: AbortSignal,
	modelId?: string,
	effort?: string,
): Promise<PromptRecord> {
	const timestamp = new Date().toISOString();
	const root = resolveRoot(vaultFolder);
	const connectors = getConnectorNames(root);
	try {
		const execList = [
			'-p',
			toSend,
			'--output-format',
			'json',
			'--permission-mode',
			'acceptEdits',
			...CLEAN_START_FLAGS,
			'--add-dir',
			root,
			...linkedFolders.flatMap((folder) => ['--add-dir', folder]),
			'--allowed-tools',
			...ALLOWED_TOOLS,
			...connectors.map((name) => `mcp__${name}`),
		];
		if (connectors.length > 0) {
			execList.push(
				'--mcp-config',
				new ConfigFolder(root).paths.connectorsFile,
			);
		}
		if (modelId) execList.push('--model', modelId);
		if (effort) execList.push('--effort', effort);
		if (sessionId) execList.push('--resume', sessionId);
		const { stdout } = await execFileAsync(CLAUDE_CLI_PATH, execList, {
			cwd: vaultFolder,
			signal,
			timeout: CLI_TIMEOUT_MS,
		});
		return {
			model: 'claude',
			timestamp,
			prompt,
			output: toModelOutput(JSON.parse(stdout)),
		};
	} catch (error: unknown) {
		return {
			model: 'claude',
			timestamp,
			prompt,
			output: extractCliError(error, toModelOutput),
		};
	}
}
