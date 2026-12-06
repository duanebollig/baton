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
			id: 'start-session',
			name: 'Start Session',
			callback: async () => {
				const paths = this.getVaultAndRootPaths();
				if (paths.brainPath === null) {
					new Notice('No brain root found, using vault only.');
				}
				const session = new Session(paths.vaultPath);
				console.log(
					(await session.ask('claude', 'say 1. (nothing else)'))
						.output.response,
				);
				console.log(
					(await session.ask('claude', 'say hello. (nothing else)'))
						.output.response,
				);
				console.log(
					(await session.ask('claude', 'say duane. (nothing else)'))
						.output.response,
				);
				console.log(
					(await session.ask('gemini', 'what number did i make you say?'))
						.output.response,
				);
			},
		});
	}
}
