import {
	Plugin,
	Notice,
	FileSystemAdapter,
	TFolder,
	addIcon,
	debounce,
} from 'obsidian';
import { setCommandsAllowed } from './commandAccess';
import { setCustomCliPaths } from './cliPaths';
import { initializeConfig } from './initialize';
import { removeLinkIcons, showLinkIcons } from './linkIcons';
import { getCoreRoot } from './relays';
import { BatonSettings, BatonSettingTab, DEFAULT_SETTINGS } from './settings';
import { markSidebars, unmarkSidebars } from './sidebarClasses';
import { writeBuiltinSkills } from './skills';
import { BatonView, VIEW_ID } from './view';

/** Plugin entry point: registers the icon, the chat view, and the Open chat command. */
export default class BatonPlugin extends Plugin {
	settings!: BatonSettings;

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

	/** Reads data.json, filling in defaults for anything missing. */
	private async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<BatonSettings> | null;
		this.settings = {
			cliPaths: { ...DEFAULT_SETTINGS.cliPaths, ...saved?.cliPaths },
			allowCommands:
				saved?.allowCommands ?? DEFAULT_SETTINGS.allowCommands,
		};
		this.applySettings();
	}

	/** Hands the settings to the code that runs the CLIs. */
	private applySettings(): void {
		setCustomCliPaths(this.settings.cliPaths);
		setCommandsAllowed(this.settings.allowCommands);
	}

	/** Saves the settings and applies them right away. */
	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.applySettings();
	}

	/** Runs when Obsidian loads the plugin. */
	async onload() {
		await this.loadSettings();
		this.addSettingTab(new BatonSettingTab(this.app, this));
		addIcon(
			'baton',
			'<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7H8C12.5 7 11.5 17 16 17H22M16 7H22M2 17H8"/></g>',
		);
		this.registerView(VIEW_ID, (leaf) => {
			const { vaultFolder, coreRoot } = this.getVaultAndCoreRoot();
			if (coreRoot === null) {
				new Notice(
					'Baton isn’t set up in this vault yet. Run its initialize command from the command palette.',
				);
			} else {
				writeBuiltinSkills(coreRoot);
			}
			return new BatonView(leaf, vaultFolder);
		});
		const { workspace } = this.app;
		const mark = () => markSidebars(workspace, VIEW_ID);
		workspace.onLayoutReady(mark);
		this.registerEvent(workspace.on('layout-change', mark));
		this.register(() => unmarkSidebars(workspace));
		this.watchLinkedFolders();
		// A model would otherwise keep working after Obsidian is gone.
		this.registerEvent(
			workspace.on('quit', () => {
				for (const { view } of workspace.getLeavesOfType(VIEW_ID)) {
					if (view instanceof BatonView) view.cancel();
				}
			}),
		);
		this.addCommand({
			id: 'open-view',
			name: 'Open chat',
			callback: () => void this.openChat(),
		});
		this.addCommand({
			id: 'initialize',
			name: 'Initialize',
			callback: () => void this.initialize(),
		});
	}

	/** Keeps the link icons in the file list up to date. */
	private watchLinkedFolders(): void {
		const { workspace, vault } = this.app;
		const { adapter } = vault;
		if (!(adapter instanceof FileSystemAdapter)) return;
		const vaultFolder = adapter.getBasePath();
		// Waits for a burst of changes to end, since each run reads the whole vault.
		const refresh = debounce(
			() => showLinkIcons(workspace, vaultFolder, vault.configDir),
			200,
			true,
		);
		// Vault events only from here on: loading fires "create" for every folder.
		workspace.onLayoutReady(() => {
			refresh();
			this.registerEvent(workspace.on('layout-change', refresh));
			this.registerEvent(
				vault.on('create', (file) => {
					if (file instanceof TFolder) refresh();
				}),
			);
			this.registerEvent(
				vault.on('rename', (file) => {
					if (file instanceof TFolder) refresh();
				}),
			);
		});
		this.register(() => {
			refresh.cancel();
			removeLinkIcons(workspace);
		});
	}

	/**
	 * Shows the chat in the right sidebar, opening it if needed.
	 * @returns the chat view, or null if there's no sidebar to put it in.
	 */
	private async openChat(): Promise<BatonView | null> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_ID)[0];
		if (!leaf) {
			const right = workspace.getRightLeaf(false);
			if (!right) return null;
			await right.setViewState({ type: VIEW_ID, active: true });
			leaf = right;
		}
		await workspace.revealLeaf(leaf);
		return leaf.view instanceof BatonView ? leaf.view : null;
	}

	/** Creates _Baton-Config/ in this vault, then has a model ask the setup questions in the chat. */
	private async initialize(): Promise<void> {
		const { vaultFolder, coreRoot } = this.getVaultAndCoreRoot();
		if (coreRoot !== null) {
			new Notice(
				`Baton is already set up in ${coreRoot}. To change your answers, type /setup in the chat.`,
			);
			return;
		}
		try {
			initializeConfig(vaultFolder);
		} catch (error) {
			new Notice(`Couldn’t set up Baton: ${String(error)}`);
			return;
		}
		const view = await this.openChat();
		await view?.startSetup();
	}
}
