import { Plugin, Notice, FileSystemAdapter } from 'obsidian';
import {
	findBrainRoot,
	getInstructionPaths,
	produceInstructions,
} from './instructions';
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
		this.registerView(VIEW_ID, (leaf) => {
			const { vaultPath, brainPath } = this.getVaultAndRootPaths();
			if (brainPath === null) {
				new Notice('No brain root found, using vault only.');
			}
			const instructions = produceInstructions(
				getInstructionPaths(vaultPath, brainPath ?? vaultPath),
			);
			return new BatonView(
				leaf,
				vaultPath,
				instructions,
				brainPath ?? vaultPath,
			);
		});
		this.addCommand({
			id: 'open-view',
			name: 'Open chat',
			callback: async () => {
				const { workspace } = this.app;
				let leaf = workspace.getLeavesOfType(VIEW_ID)[0];
				if (!leaf) {
					const right = workspace.getRightLeaf(false);
					if (!right) return;
					await right.setViewState({ type: VIEW_ID, active: true });
					leaf = right;
				}
				void workspace.revealLeaf(leaf);
			},
		});
	}
}
