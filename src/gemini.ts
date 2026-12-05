import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import { ModelOutput, PromptRecord } from './types';
import { extractCliError } from './utils';

const AGY = path.join(os.homedir(), '.local', 'bin', 'agy');
const BATON_DIRECTORY = path.join(os.tmpdir(), 'baton');

interface RawAgyOutput {
	response: string;
	status: string;
	error?: string;
    conversation_id: string
}

function toModelOutput(raw: unknown): ModelOutput {
	const data = raw as RawAgyOutput;
	return {
		response: data.response ?? '',
		status: data.status === 'SUCCESS' ? 'SUCCESS' : 'ERROR',
		error: data.error,
        sessionId: data.conversation_id === '' ? undefined : data.conversation_id,
	};
}

export function startGeminiSession(instructions: string): void {
	fs.mkdirSync(BATON_DIRECTORY, { recursive: true });
	fs.writeFileSync(path.join(BATON_DIRECTORY, 'AGENTS.md'), instructions);
}

const execFileAsync = promisify(execFile);

export async function askGemini(prompt: string, sessionId?: string): Promise<PromptRecord> {
	const timestamp = new Date().toISOString();
	try {
        const execList = ['-p', prompt, '--output-format', 'json'];
        if (sessionId) {
            execList.push('--conversation', sessionId);
        }
		const { stdout } = await execFileAsync(
			AGY,
			execList,
			{ cwd: BATON_DIRECTORY },
		);
		return { model: 'gemini', timestamp, prompt, output: toModelOutput(JSON.parse(stdout)) };
	} catch (error: unknown) {
		return {
            model: 'gemini',
			timestamp,
			prompt,
			output: extractCliError(error, toModelOutput),
		};
	}
}
