import { Plugin, Notice, FileSystemAdapter } from 'obsidian';
import {
	findBrainRoot,
	getClaudePaths,
	produceInstructions,
} from './instructions';
import { Session } from './session';
import { BatonView, VIEW_ID } from './view';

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
		this.registerView(VIEW_ID, (leaf) => new BatonView(leaf));
		this.addCommand({
			id: 'open-baton',
			name: 'Open Baton',
			callback: async () => {
				const { workspace } = this.app;
				let leaf = workspace.getLeavesOfType(VIEW_ID)[0];
				if (!leaf) {
					const right = workspace.getRightLeaf(false);
					if (!right) return;
					await right.setViewState({ type: VIEW_ID, active: true });
					leaf = right;
				}
				workspace.revealLeaf(leaf);
			},
		});
	}
}
