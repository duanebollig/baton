import { Plugin, Notice, FileSystemAdapter } from 'obsidian';
import {
	findBrainRoot,
	getClaudePaths,
	produceInstructions,
} from './instructions';
import { askGemini, startGeminiSession } from './gemini';

export default class BatonPlugin extends Plugin {
	async onload() {
		this.addCommand({
			id: 'hello-world',
			name: 'Say Hello',
			callback: () => new Notice('Hello!'),
		});
		this.addCommand({
			id: 'show-instruction-files',
			name: 'Show Instruction Files',
			callback: () => {
				const adapter = this.app.vault.adapter;
				if (!(adapter instanceof FileSystemAdapter)) {
					new Notice(
						`Adapter is not a FileSystemAdapter instance.\nGot: ${adapter.constructor.name}`,
					);
					return;
				}
				const vaultPath = adapter.getBasePath();
				const brainRoot = findBrainRoot(vaultPath);
				if (brainRoot === null) {
					new Notice('No brain root found, using vault only.');
				}
				const claudePaths = getClaudePaths(
					vaultPath,
					brainRoot ?? vaultPath,
				);
				const claudeInstructions = produceInstructions(claudePaths);
				console.log(claudeInstructions);
			},
		});
		this.addCommand({
			id: 'prompt-gemini',
			name: 'Prompt Gemini',
			callback: async () => {
				const reply = await askGemini(
					'whats your current worknig directory?',
				);
				console.log(reply.output.response);
			},
		});
		this.addCommand({
			id: 'start-gemini-session',
			name: 'Start Gemini Session',
			callback: () => {
				const adapter = this.app.vault.adapter;
				if (!(adapter instanceof FileSystemAdapter)) {
					new Notice(
						`Adapter is not a FileSystemAdapter instance.\nGot: ${adapter.constructor.name}`,
					);
					return;
				}
				const vaultPath = adapter.getBasePath();
				const brainRoot = findBrainRoot(vaultPath);
				if (brainRoot === null) {
					new Notice('No brain root found, using vault only.');
				}
				startGeminiSession(
					produceInstructions(
						getClaudePaths(vaultPath, brainRoot ?? vaultPath),
					),
				);
			},
		});
	}
}
