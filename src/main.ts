import { Plugin, Notice, FileSystemAdapter, addIcon } from 'obsidian';
import { getCoreRoot } from './relays';
import { writeBuiltinSkills } from './skills';
import { BatonView, VIEW_ID } from './view';

/** Plugin entry point: registers the icon, the chat view, and the Open chat command. */
export default class BatonPlugin extends Plugin {
	/**
	 * Gets the vault's folder on disk and its core root.
	 * Throws (and shows a Notice) if the vault isn't on the local filesystem.
	 * @returns the vault folder, and the core root (null if there isn't one).
	 */
	getVaultAndCoreRoot(): { vaultFolder: string; coreRoot: string | null } {
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) {
			new Notice(
				`Adapter is not a FileSystemAdapter instance.\nGot: ${adapter.constructor.name}`,
			);
			throw new Error('');
		}
		const vaultFolder = adapter.getBasePath();
		return {
			vaultFolder,
			coreRoot: getCoreRoot(vaultFolder),
		};
	}
	/** Runs when Obsidian loads the plugin. */
	async onload() {
		addIcon(
			'baton',
			'<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7H8C12.5 7 11.5 17 16 17H22M16 7H22M2 17H8"/></g>',
		);
		this.registerView(VIEW_ID, (leaf) => {
			const { vaultFolder, coreRoot } = this.getVaultAndCoreRoot();
			if (coreRoot === null) {
				new Notice('No core root found, using vault only.');
			} else {
				writeBuiltinSkills(coreRoot);
			}
			return new BatonView(leaf, vaultFolder);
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
