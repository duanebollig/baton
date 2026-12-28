/** Models Baton can run. */
export type ModelName = 'claude' | 'gemini';

/** One model a CLI offers. */
export interface ModelOption {
	/** Value for --model; empty = no flag (the CLI's own default). */
	id: string;
	/** Name with its version number, like "Opus 5.6". */
	label: string;
	/** Values --effort accepts for this model. */
	efforts: string[];
	/** The one the CLI uses when no model is given. */
	isDefault?: boolean;
}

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
