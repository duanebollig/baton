import * as fs from 'fs';

import { askClaude } from './claude';
import { askGemini } from './gemini';
import { ModelName, PromptRecord } from './types';
import { getRelayFiles, buildRelays, resolveRoot } from './relays';
import {
	getPreviousSessionTail,
	newTranscriptFile,
	toTurn,
} from './transcripts';
import { loadMemory } from './memory';
import { getLinkedFolders } from './links';

const NUM_PREVIOUS_TURNS = 10;

export class Session {
	private records: PromptRecord[] = [];
	private sessionIds: Partial<Record<ModelName, string>> = {};
	private readonly vaultFolder: string;
	private readonly transcriptFile: string;
	private abortController?: AbortController;
	private readonly root: string;
	private readonly obsidianConfigFolder: string;

	constructor(vaultFolder: string, obsidianConfigFolder: string) {
		this.vaultFolder = vaultFolder;
		this.transcriptFile = newTranscriptFile(vaultFolder);
		this.root = resolveRoot(vaultFolder);
		this.obsidianConfigFolder = obsidianConfigFolder;
	}

	public async ask(
		model: ModelName,
		prompt: string,
		modelId?: string,
		effort?: string,
	): Promise<PromptRecord> {
		this.abortController = new AbortController();
		const symlinks = getLinkedFolders(
			this.vaultFolder,
			this.obsidianConfigFolder,
		);
		const toSend = this.buildPromptFor(model, prompt);
		let response: PromptRecord;
		switch (model) {
			case 'claude':
				response = await askClaude(
					prompt,
					toSend,
					this.vaultFolder,
					symlinks,
					this.sessionIds[model],
					this.abortController.signal,
					modelId,
					effort,
				);
				break;
			case 'gemini':
				response = await askGemini(
					prompt,
					toSend,
					this.vaultFolder,
					symlinks,
					this.sessionIds[model],
					this.abortController.signal,
					modelId,
					effort,
				);
				break;
		}
		this.sessionIds[model] ??= response.output.sessionId;
		if (this.abortController.signal.aborted) {
			response.output.status = 'CANCELLED';
			response.output.response = '[CANCELLED]';
		}
		this.records.push(response);
		fs.appendFileSync(this.transcriptFile, JSON.stringify(response) + '\n');
		return response;
	}

	public cancelPrompt(): void {
		this.abortController?.abort();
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
		if (missingRecords.length === 0) return;
		const missingTurns = missingRecords.reverse().map(toTurn);
		return `Earlier turns of this conversation, answered by another model. You haven't seen them yet. Oldest first: ${JSON.stringify(missingTurns)}`;
	}

	private loadRelays(): string | undefined {
		return buildRelays(getRelayFiles(this.vaultFolder));
	}

	private buildBase(): string {
		return [
			`Core root: ${this.root}`,
			this.loadRelays(),
			loadMemory(this.root),
			getPreviousSessionTail(
				this.vaultFolder,
				this.transcriptFile,
				NUM_PREVIOUS_TURNS,
			),
		]
			.filter(Boolean)
			.join('\n');
	}
}
