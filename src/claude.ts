import { execFile } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import { ModelOutput, PromptRecord } from './types';
import { extractCliError } from './utils';

const CLAUDE = path.join(os.homedir(), '.local', 'bin', 'claude');

interface RawClaudeOutput {
	result: string;
	is_error: boolean;
}

function toModelOutput(raw: unknown): ModelOutput {
	const data = raw as RawClaudeOutput;
    const isOk = !data.is_error;
	return {
		response: (data.result && isOk) ? data.result : '',
		status: isOk ? 'SUCCESS' : 'ERROR',
		error: !isOk ? data.result : undefined,
	};
}

const execFileAsync = promisify(execFile);
export async function askClaude(
	prompt: string,
	vaultPath: string,
): Promise<PromptRecord> {
	const timestamp = new Date().toISOString();
	try {
		const { stdout } = await execFileAsync(
			CLAUDE,
			[
				'-p',
				prompt,
				'--output-format',
				'json',
			],
			{ cwd: vaultPath },
		);
		return { timestamp, prompt, output: toModelOutput(JSON.parse(stdout)) };
	} catch (error: unknown) {
		return {
			timestamp,
			prompt,
			output: extractCliError(error, toModelOutput),
		};
	}
}

// {
//     "duration_api_ms":2509,
//     "stop_reason":"end_turn",
//     "session_id":"f87e35ec-c0ae-40db-9ae6-8007d000a869",
//     "total_cost_usd":0.07026020000000001,
//     "usage":{
//         "input_tokens":2,
//         "cache_creation_input_tokens":8540,
//         "cache_read_input_tokens":8261,
//         "output_tokens":14,
//         "output_tokens_details":{"thinking_tokens":0},
//         "server_tool_use":{
//             "web_search_requests":0,
//             "web_fetch_requests":0
//         },
//         "service_tier":"standard",
//         "cache_creation":{
//             "ephemeral_1h_input_tokens":8540,
//             "ephemeral_5m_input_tokens":0
//         },
//         "inference_geo":"global",
//         "iterations":[
//             {
//                 "input_tokens":2,
//                 "output_tokens":14,
//                 "cache_read_input_tokens":8261,
//                 "cache_creation_input_tokens":8540,
//                 "cache_creation":{
//                     "ephemeral_5m_input_tokens":0,
//                     "ephemeral_1h_input_tokens":8540
//                 },
//                 "type":"message"
//             }
//         ],
//         "speed":"standard"
//     },
//     "modelUsage":{
//         "claude-opus-5-5":{
//             "inputTokens":2,
//             "outputTokens":14,
//             "cacheReadInputTokens":8261,
//             "cacheCreationInputTokens":8540,
//             "webSearchRequests":0,
//             "costUSD":0.07026020000000001,
//             "contextWindow":1000000,
//             "maxOutputTokens":128000,
//             "thinkingTokens":0,
//             "canonicalModel":"claude-opus-5-5",
//             "provider":"firstParty",
//             "costBasis":"list"
//         }
//     },
//     "permission_denials":[],
//     "terminal_reason":"completed",
//     "fast_mode_state":"off",
//     "fast_mode_disabled_reason":"sdk_opt_in_required",
//     "subagent_stats":{
//         "spawned":0,
//         "requested":{
//             "background":0,
//             "foreground":0,
//             "unset":0
//         },
//         "started_in_background":0,
//         "max_depth":0,
//         "spawned_by_subagents":0,
//         "completed":0,
//         "failed":0,
//         "killed":{
//             "parent":0,
//             "user":0,
//             "system":0
//         },
//         "refused":{
//             "depth_limit":0,
//             "concurrency_limit":0,
//             "budget":0
//         },
//         "by_type":{}
//     },
//     "is_error":false,
//     "num_turns":1,
//     "subtype":"success",
//     "api_error_status":null,
//     "result":"Hi! What can I help you with today?",
//     "ttft_ms":2526,
//     "type":"result",
//     "duration_ms":2575,
//     "uuid":"9bd23533-8027-435e-b638-a7fd3d5d4291",
//     "ttft_stream_ms":1498,
//     "time_to_request_ms":66,
//     "first_content_frame_ms":1498,
//     "queued_turn_count":0,
//     "result_index":0
// }
