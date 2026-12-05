import { Plugin, Notice, FileSystemAdapter } from 'obsidian';
import {
	findBrainRoot,
	getClaudePaths,
	produceInstructions,
} from './instructions';
import { askGemini, startGeminiSession } from './gemini';
import { askClaude } from './claude';
import { Session } from './session';

export default class BatonPlugin extends Plugin {
	getVaultAndRootPaths(): { vaultPath: string; brainPath: string | null } {
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) {
			new Notice(
				`Adapter is not a FileSystemAdapter instance.\nGot: ${adapter.constructor.name}`,
			);
			throw new Error('');
		}
		const vaultPath = adapter.getBasePath();
		return {
			vaultPath,
			brainPath: findBrainRoot(vaultPath),
		};
	}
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
				const paths = this.getVaultAndRootPaths();
				if (paths.brainPath === null) {
					new Notice('No brain root found, using vault only.');
				}
				const claudePaths = getClaudePaths(
					paths.vaultPath,
					paths.brainPath ?? paths.vaultPath,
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
					'my favorite number is 7',
				);
			},
		});
		this.addCommand({
			id: 'start-gemini-session',
			name: 'Start Gemini Session',
			callback: () => {
				const paths = this.getVaultAndRootPaths();
				startGeminiSession(
					produceInstructions(
						getClaudePaths(
							paths.vaultPath,
							paths.brainPath ?? paths.vaultPath,
						),
					),
				);
			},
		});
		this.addCommand({
			id: 'prompt-claude',
			name: 'Prompt Claude',
			callback: async () => {
				const paths = this.getVaultAndRootPaths();
				if (paths.brainPath === null) {
					new Notice('No brain root found, using vault only.');
				}
				const reply = await askClaude(
					'my favorite number is 5',
					paths.vaultPath,
				);
			},
		});
		this.addCommand({
			id: 'start-session',
			name: 'Start Session',
			callback: async () => {
				const paths= this.getVaultAndRootPaths();
				if (paths.brainPath === null) {
					new Notice('No brain root found, using vault only.');
				}
				const session = new Session(paths.vaultPath);
				console.log((await session.ask('claude', 'my favorite number is 6')).output.response);
				console.log((await session.ask('claude', 'what is 2+2?')).output.response);
				console.log((await session.ask('claude', 'what is my favorite number?')).output.response);
			}
		})
	}
}
