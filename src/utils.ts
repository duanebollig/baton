import { ModelOutput, CliExecError } from './types';

export function createErrorOutput(message: string): ModelOutput {
	return {
		response: '',
		status: 'ERROR',
		error: message,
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
		execError.message ||
		`CLI exited with code ${execError.code ?? 'unknown'}`;
	return createErrorOutput(fallbackMessage);
}
