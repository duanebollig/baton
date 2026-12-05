export type ModelName = 'claude' | 'gemini';

export interface ModelOutput {
	response: string;
	status: 'SUCCESS' | 'ERROR';
	error?: string;
    sessionId?: string
}

export interface PromptRecord {
    model: ModelName
	timestamp: string;
	prompt: string;
	output: ModelOutput;
}

export interface CliExecError {
	stdout?: string;
	stderr?: string;
	message?: string;
	code?: number | string;
}
