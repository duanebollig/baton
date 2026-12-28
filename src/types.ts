/** Models Baton can run. */
export type ModelName = 'claude' | 'gemini';

/** What every adapter returns, whichever CLI ran. */
export interface ModelOutput {
	response: string;
	status: 'SUCCESS' | 'ERROR' | 'CANCELLED';
	sessionId?: string;
}

/** One turn: who answered, when, what was asked, and the answer. One transcript line per turn. */
export interface PromptRecord {
	model: ModelName;
	timestamp: string;
	prompt: string;
	output: ModelOutput;
}

/** Fields Node attaches to an error from execFile. */
export interface CliExecError {
	message?: string;
	stdout?: string;
	stderr?: string;
	code?: number | string;
	killed?: boolean;
}
