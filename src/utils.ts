import { ModelOutput, CliExecError } from './types';

export const CLI_TIMEOUT_MS = 300_000;

export function createErrorOutput(message: string): ModelOutput {
	return {
		response: message,
		status: 'ERROR',
	};
}

export function extractCliError(
	err: unknown,
	parseStdout: (raw: unknown) => ModelOutput,
): ModelOutput {
	const execError = err as CliExecError;
	if (execError.stdout) {
		try {
			return parseStdout(JSON.parse(execError.stdout));
		} catch {
			// stdout wasn't JSON, fall through
		}
	}
	const fallbackMessage =
		execError.stderr?.trim() ||
		(execError.killed && 'CLI killed, likely timeout') ||
		`CLI exited with code ${execError.code ?? 'unknown'}`;
	return createErrorOutput(fallbackMessage);
}

export function getNowTimestamp(): { date: string; time: string } {
	const now = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return {
		date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
		time: `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
	};
}
