import { Plugin, Notice, FileSystemAdapter } from 'obsidian';
import {
	findBrainRoot,
	getClaudePaths,
	produceInstructions,
} from './instructions';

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
	}
}
