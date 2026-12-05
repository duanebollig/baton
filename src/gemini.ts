import { execFile } from 'child_process';
import { promisify } from 'util';
import { ModelOutput, PromptRecord, CliExecError } from './types';
import * as os from 'os';
import * as path from 'path';
import { extractCliError } from './utils';

const AGY = path.join(os.homedir(), '.local', 'bin', 'agy');
const execFileAsync = promisify(execFile);

interface RawAgyOutput {
	response: string;
	status: string;
	error?: string;
}

function toModelOutput(raw: unknown): ModelOutput {
	const data = raw as RawAgyOutput;
	return {
		response: data.response,
		status: data.status,
		error: data.error,
	};
}

export async function askGemini(prompt: string): Promise<PromptRecord> {
	const timestamp = new Date().toISOString();
	try {
		const { stdout } = await execFileAsync(AGY, [
			'-p',
			prompt,
			'--output-format',
			'json',
		]);
		return { timestamp, prompt, output: toModelOutput(JSON.parse(stdout)) };
	} catch (error: unknown) {
		return {
			timestamp,
			prompt,
			output: extractCliError(error, toModelOutput),
		};
	}
}
