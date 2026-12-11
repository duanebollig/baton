import { Plugin, Notice, FileSystemAdapter, addIcon } from 'obsidian';
import { getBrainRoot } from './instructions';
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
			brainPath: getBrainRoot(vaultPath),
		};
	}
	async onload() {
		addIcon(
			'baton',
			'<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7H8C12.5 7 11.5 17 16 17H22M16 7H22M2 17H8"/></g>',
		);
		this.registerView(VIEW_ID, (leaf) => {
			const { vaultPath, brainPath } = this.getVaultAndRootPaths();
			if (brainPath === null) {
				new Notice('No brain root found, using vault only.');
			}
			return new BatonView(leaf, vaultPath);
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
