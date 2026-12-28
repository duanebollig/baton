import { ModelOutput } from './types';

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
 * Turns a failed CLI call into a ModelOutput.
 * @param error - what was thrown.
 * @returns the error output.
 */
export function toErrorOutput(error: unknown): ModelOutput {
	return createErrorOutput(
		error instanceof Error ? error.message : String(error),
	);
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
