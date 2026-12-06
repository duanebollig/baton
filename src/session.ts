import * as path from 'path';
import * as fs from 'fs';

import { askClaude } from './claude';
import { askGemini } from './gemini';
import { ModelName, PromptRecord } from './types';
import { getInstructionPaths, buildInstructions } from './instructions';

export class Session {
	private records: PromptRecord[] = [];
	private sessionIds: Partial<Record<ModelName, string>> = {};
	private readonly vaultPath: string;
	private readonly transcriptFile: string;

	constructor(vaultPath: string, brainRoot: string) {
		this.vaultPath = vaultPath;
		const transcriptsPath = path.join(brainRoot, 'Transcripts');
		fs.mkdirSync(transcriptsPath, { recursive: true });
		const stamp = this.getNowTimestamp();

		this.transcriptFile = path.join(
			transcriptsPath,
			`${stamp.date}_${stamp.time}.jsonl`,
		);
	}

	public getVaultPath(): string {
		return this.vaultPath;
	}

	public async ask(model: ModelName, prompt: string): Promise<PromptRecord> {
		let response: PromptRecord;
		switch (model) {
			case 'claude':
				response = await askClaude(
					prompt,
					this.buildPromptFor(model, prompt),
					this.vaultPath,
					this.sessionIds[model],
				);
				break;
			case 'gemini':
				response = await askGemini(
					prompt,
					this.buildPromptFor(model, prompt),
					this.sessionIds[model],
				);
				break;
		}
		this.records.push(response);
		this.setSessionId(model, response);
		fs.appendFileSync(this.transcriptFile, JSON.stringify(response) + '\n');
		return response;
	}

	private setSessionId(model: ModelName, response: PromptRecord): void {
		this.sessionIds[model] ??= response.output.sessionId;
	}

	private getNowTimestamp(): { date: string; time: string } {
		const now = new Date();
		const pad = (n: number) => String(n).padStart(2, '0');
		return {
			date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
			time: `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`,
		};
	}

	private buildPromptFor(model: ModelName, prompt: string): string {
		const promptBlocks = [];
		const base = !this.sessionIds[model] ? this.buildBase() : '';
		base && promptBlocks.push(base);

		const missingTurns = this.getMissingTurns(model);
		missingTurns && promptBlocks.push(missingTurns);

		const userPrompt =
			promptBlocks.length > 0
				? `Answer the following prompt: ${prompt}`
				: prompt;
		promptBlocks.push(userPrompt);

		return promptBlocks.join('\n');
	}

	private getMissingTurns(model: ModelName): string | undefined {
		const missingRecords: PromptRecord[] = [];
		for (let i = this.records.length - 1; i >= 0; i--) {
			if (this.records[i]!.model === model) break;
            missingRecords.push(this.records[i]!);
		}
		if (missingRecords.length === 0) {
			return;
		}
		const missingTurns = missingRecords.reverse().map((r) => ({
			model: r.model,
			status: r.output.status,
			prompt: r.prompt,
			response: r.output.response,
		}));
		return `Earlier turns of this conversation, answered by another model. You haven't seen them yet. Oldest first: ${JSON.stringify(missingTurns)}`;
	}

	private loadInstructions(): string | undefined {
		return buildInstructions(getInstructionPaths(this.vaultPath));
	}

	private buildBase(): string {
		return [this.loadInstructions()].filter(Boolean).join('\n');
	}
}
