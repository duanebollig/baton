import { ModelOutput, CliExecError } from './types';

/** How long a CLI call may run before it's killed (5 minutes). */
export const CLI_TIMEOUT_MS = 300_000;

/** How long listing a CLI's models may take. */
export const LIST_TIMEOUT_MS = 20_000;

/**
 * Wraps an error message as a ModelOutput with status ERROR.
 * @param message - what went wrong.
 * @returns the error output.
 */
export function createErrorOutput(message: string): ModelOutput {
	return {
		response: message,
		status: 'ERROR',
	};
}

/**
 * Turns a failed CLI call into a ModelOutput. If the CLI still printed JSON, that's parsed with the
 * adapter's own converter; otherwise the message comes from stderr, a timeout, the error itself (the CLI never ran), or the exit code.
 * @param err - the error thrown by execFile.
 * @param parseStdout - the adapter's toModelOutput.
 * @returns the model's output.
 */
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
		(execError.code === undefined && execError.message) ||
		`CLI exited with code ${execError.code ?? 'unknown'}`;
	return createErrorOutput(fallbackMessage);
}

/**
 * Current local date and time for transcript file names.
 * @returns date as YYYY-MM-DD and time as HHMMSS.
 */
export function getNowTimestamp(): { date: string; time: string } {
	const now = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return {
		date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
		time: `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
	};
}
