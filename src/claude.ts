import { execFile } from 'child_process';
import * as os from 'os';
import { promisify } from 'util';

import {
	Activity,
	ActivityTracker,
	describeTool,
	REPLYING,
	THINKING,
} from './activity';
import { findCli } from './cliPaths';
import { areCommandsAllowed } from './commandAccess';
import { ConfigFolder } from './configFolder';
import { getConnectorNames } from './connectors';
import { ModelOption, ModelOutput, PromptRecord } from './types';
import { runCli } from './runCli';
import { createErrorOutput, LIST_TIMEOUT_MS, toErrorOutput } from './utils';
import { resolveRoot } from './relays';

/** Always allowed. */
const ALLOWED_TOOLS = ['WebSearch', 'WebFetch'];

/** Any command. Only allowed if the user turns commands on in the settings. */
const COMMAND_TOOLS = ['Bash'];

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

/** The parts of Claude's live events that say what it's doing. */
interface RawClaudeEvent {
	type: string;
	/** On "stream_event": a new piece of the answer is starting. */
	event?: {
		type: string;
		content_block?: { type: string; name?: string };
	};
	/** On "assistant" (tool calls) and "user" (their results). */
	message?: {
		content?:
			| string
			| {
					type: string;
					id?: string;
					name?: string;
					input?: Record<string, unknown>;
					tool_use_id?: string;
			  }[];
	};
}

/** Updates the status line from one of Claude's live events. */
function trackActivity(tracker: ActivityTracker, raw: RawClaudeEvent): void {
	if (raw.event?.type === 'content_block_start') {
		const block = raw.event.content_block;
		if (block?.type === 'text') tracker.show(REPLYING);
		else if (block?.type === 'tool_use' && block.name) {
			tracker.show(describeTool(block.name));
		} else tracker.show(THINKING);
	}
	const content = raw.message?.content;
	if (!Array.isArray(content)) return;
	for (const block of content) {
		if (block.type === 'tool_use' && block.id && block.name) {
			tracker.start(block.id, describeTool(block.name, block.input));
		} else if (block.type === 'tool_result' && block.tool_use_id) {
			tracker.finish(block.tool_use_id);
		}
	}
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
 * @param onActivity - called whenever the model starts doing something else.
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
	onActivity: (activity: Activity) => void = () => {},
): Promise<PromptRecord> {
	const timestamp = new Date().toISOString();
	const root = resolveRoot(vaultFolder);
	const connectors = getConnectorNames(root);
	const tracker = new ActivityTracker(onActivity);
	let result: ModelOutput | undefined;
	try {
		const execList = [
			'-p',
			toSend,
			'--output-format',
			'stream-json',
			'--verbose',
			'--include-partial-messages',
			'--permission-mode',
			'acceptEdits',
			...CLEAN_START_FLAGS,
			'--add-dir',
			root,
			...linkedFolders.flatMap((folder) => ['--add-dir', folder]),
			'--allowed-tools',
			...ALLOWED_TOOLS,
			...(areCommandsAllowed() ? COMMAND_TOOLS : []),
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
		await runCli(
			cli,
			execList,
			vaultFolder,
			(event) => {
				const raw = event as RawClaudeEvent;
				if (raw.type === 'result') result = toModelOutput(raw);
				else trackActivity(tracker, raw);
			},
			signal,
		);
		result ??= createErrorOutput('Claude stopped without an answer.');
	} catch (error: unknown) {
		// Claude also exits with an error after printing a result that explains it.
		result ??= toErrorOutput(error);
	}
	return { model: 'claude', timestamp, prompt, output: result };
}
