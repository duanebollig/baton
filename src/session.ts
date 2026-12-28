import * as fs from 'fs';

import { Activity } from './activity';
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
import { expandSkill, loadSkills } from './skills';

const NUM_PREVIOUS_TURNS = 10;

/** One conversation: the turns from both models, each model's CLI session ID, and the transcript file. */
export class Session {
	private records: PromptRecord[] = [];
	private sessionIds: Partial<Record<ModelName, string>> = {};
	private readonly vaultFolder: string;
	private readonly transcriptFile: string;
	private abortController?: AbortController;
	private readonly root: string;
	private readonly obsidianConfigFolder: string;

	/**
	 * Starts a session for a vault.
	 * @param vaultFolder - the vault's folder on disk.
	 * @param obsidianConfigFolder - name of Obsidian's config folder, skipped when looking for linked folders.
	 */
	constructor(vaultFolder: string, obsidianConfigFolder: string) {
		this.vaultFolder = vaultFolder;
		this.transcriptFile = newTranscriptFile(vaultFolder);
		this.root = resolveRoot(vaultFolder);
		this.obsidianConfigFolder = obsidianConfigFolder;
	}

	/**
	 * Sends a prompt to one model with whatever context it hasn't seen yet,
	 * then saves the turn in the session and appends it to the transcript.
	 * @param model - which model answers.
	 * @param prompt - what the user typed.
	 * @param modelId - version flag (e.g. opus); the CLI's default if empty.
	 * @param effort - effort flag; the CLI's default if empty.
	 * @param onActivity - called whenever the model starts doing something else.
	 * @returns the turn's record (status CANCELLED if the user stopped it).
	 */
	public async ask(
		model: ModelName,
		prompt: string,
		modelId?: string,
		effort?: string,
		onActivity?: (activity: Activity) => void,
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
					onActivity,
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
					onActivity,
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

	/** Stops the running CLI call, if there is one. */
	public cancelPrompt(): void {
		this.abortController?.abort();
	}

	/**
	 * Builds what actually gets sent to a model: the base block (only on its first turn),
	 * the turns it missed from the other model, then the user's prompt (with `/name` expanded into the skill).
	 * @param model - the model about to answer.
	 * @param prompt - what the user typed.
	 * @returns the full text to send.
	 */
	private buildPromptFor(model: ModelName, prompt: string): string {
		const promptBlocks = [];
		const base = !this.sessionIds[model] ? this.buildBase() : '';
		base && promptBlocks.push(base);

		const missingTurns = this.getMissingTurns(model);
		missingTurns && promptBlocks.push(missingTurns);

		const expanded = expandSkill(this.root, prompt);
		const userPrompt =
			promptBlocks.length > 0
				? `Answer the following prompt: ${expanded}`
				: expanded;
		promptBlocks.push(userPrompt);

		return promptBlocks.join('\n');
	}

	/**
	 * Collects the turns the other model answered since this model last spoke (the handoff).
	 * @param model - the model about to answer.
	 * @returns those turns as a text block, oldest first, or undefined if there are none.
	 */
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

	/** Every instruction file for this vault, joined (see getRelayFiles). */
	private loadRelays(): string | undefined {
		return buildRelays(getRelayFiles(this.vaultFolder));
	}

	/** Context a model gets on its first turn: the root, instructions, memory, and the previous session's last turns. */
	private buildBase(): string {
		return [
			`Core root: ${this.root}`,
			this.loadRelays(),
			loadMemory(this.root),
			loadSkills(this.root),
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
