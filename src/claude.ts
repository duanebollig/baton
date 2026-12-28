import { execFile } from 'child_process';
import * as os from 'os';
import { promisify } from 'util';

import { findCli } from './cliPaths';
import { ConfigFolder } from './configFolder';
import { getConnectorNames } from './connectors';
import { ModelOption, ModelOutput, PromptRecord } from './types';
import { CLI_TIMEOUT_MS, extractCliError, LIST_TIMEOUT_MS } from './utils';
import { resolveRoot } from './relays';

/** Always allowed. */
const ALLOWED_TOOLS = ['WebSearch', 'WebFetch'];

/** Only allowed if the user turns it on in the settings, since python3 and make can run anything. */
const COMMAND_TOOLS = ['Bash(git *)', 'Bash(python3 *)', 'Bash(make *)'];

let commandsAllowed = false;

/**
 * Turns COMMAND_TOOLS on or off. Called on load and whenever the setting changes.
 * @param allowed - true to let Claude run them without asking.
 */
export function setCommandsAllowed(allowed: boolean): void {
	commandsAllowed = allowed;
}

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

/** One model in Claude's reply to the initialize request. */
interface RawClaudeModel {
	value: string;
	displayName: string;
	resolvedModel?: string;
	supportedEffortLevels?: string[];
	/** True for older versions. */
	overflow?: boolean;
}

interface RawClaudeInit {
	type: string;
	response?: { response?: { models?: RawClaudeModel[] } };
}

/**
 * Asks Claude's CLI which models it has. Only starts the CLI; no prompt is sent.
 * Throws if the CLI is missing or its reply can't be read.
 * @returns the current models (older versions are left out), with the CLI's default marked.
 */
export async function listClaudeModels(): Promise<ModelOption[]> {
	const cli = await findCli('claude');
	const run = execFileAsync(
		cli.path,
		[
			'-p',
			'--input-format',
			'stream-json',
			'--output-format',
			'stream-json',
			'--verbose',
			...CLEAN_START_FLAGS,
		],
		{ cwd: os.tmpdir(), env: cli.env, timeout: LIST_TIMEOUT_MS },
	);
	run.child.stdin?.end(
		JSON.stringify({
			type: 'control_request',
			request_id: 'models',
			request: { subtype: 'initialize' },
		}) + '\n',
	);
	const { stdout } = await run;
	const raw =
		stdout
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line) as RawClaudeInit)
			.find((message) => message.type === 'control_response')?.response
			?.response?.models ?? [];

	const cliDefault = raw.find((m) => m.value === 'default');
	const models: ModelOption[] = raw
		.filter((m) => m !== cliDefault && !m.overflow)
		.map((m) => ({
			id: m.value,
			label: m.displayName,
			efforts: m.supportedEffortLevels ?? [],
			isDefault:
				cliDefault !== undefined &&
				m.resolvedModel === cliDefault.resolvedModel,
		}));
	if (cliDefault && !models.some((m) => m.isDefault)) {
		models.unshift({
			id: '',
			label: 'Default',
			efforts: cliDefault.supportedEffortLevels ?? [],
			isDefault: true,
		});
	}
	return models;
}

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
			...(commandsAllowed ? COMMAND_TOOLS : []),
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
		const cli = await findCli('claude');
		const { stdout } = await execFileAsync(cli.path, execList, {
			env: cli.env,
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
