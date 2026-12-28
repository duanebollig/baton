import {
	ButtonComponent,
	DropdownComponent,
	ItemView,
	App,
	MarkdownRenderer,
	Modal,
	Notice,
	Setting,
	TextAreaComponent,
	WorkspaceLeaf,
	setIcon,
} from 'obsidian';
import { Activity, THINKING } from './activity';
import { listClaudeModels } from './claude';
import { findCli } from './cliPaths';
import {
	addFilesToPrompt,
	DroppedFile,
	getDroppedFolder,
	isReadable,
	saveDroppedFile,
} from './droppedFiles';
import { listGeminiModels } from './gemini';
import { linkFolder } from './linkFolder';
import { resolveRoot } from './relays';
import { Session } from './session';
import { listSkills } from './skills';
import { SlashMenu } from './slashMenu';
import { ModelName, ModelOption } from './types';

export const VIEW_ID = 'baton-view';

const MODEL_LABELS: Record<ModelName, string> = {
	claude: 'Claude',
	gemini: 'Gemini',
};

/** Effort levels in order, with their labels. Each model says which ones it accepts. */
const EFFORT_LABELS: Record<string, string> = {
	low: 'Low',
	medium: 'Medium',
	high: 'High',
	xhigh: 'XHigh',
	max: 'Max',
};

/** Shown until a CLI has listed its own models, or if it can't. */
const FALLBACK_MODELS: Record<ModelName, ModelOption[]> = {
	claude: [
		{
			id: '',
			label: 'Default',
			efforts: Object.keys(EFFORT_LABELS),
			isDefault: true,
		},
	],
	gemini: [
		{
			id: '',
			label: 'Default',
			efforts: ['low', 'medium', 'high', 'xhigh'],
			isDefault: true,
		},
	],
};

/** How often to say that a model is still working. */
const SLOW_NOTICE_MS = 5 * 60_000;

/** Narrowest the window may get while Baton is open: ribbon + Baton's 396 px sidebar + borders. */
const MIN_WINDOW_WIDTH = 456;

interface ElectronWindow {
	getMinimumSize(): [number, number];
	setMinimumSize(width: number, height: number): void;
}

/** Obsidian exposes Electron's remote window; there are no bundled types for it. */
function getElectronWindow(): ElectronWindow | null {
	const req = (window as unknown as { require?: (m: string) => unknown })
		.require;
	const electron = req?.('electron') as
		{ remote?: { getCurrentWindow?: () => ElectronWindow } } | undefined;
	return electron?.remote?.getCurrentWindow?.() ?? null;
}

/** Shrinks a <select> to its current label (a select is otherwise as wide as its longest option). */
function fitSelect(select: HTMLSelectElement): void {
	const label = select.selectedOptions[0]?.text ?? '';
	const probe = createSpan({ text: label });
	const style = getComputedStyle(select);
	probe.setCssStyles({
		position: 'absolute',
		visibility: 'hidden',
		whiteSpace: 'pre',
		font: style.font,
		letterSpacing: style.letterSpacing,
	});
	document.body.appendChild(probe);
	const textWidth = probe.getBoundingClientRect().width;
	probe.remove();
	const padding =
		parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
	select.setCssStyles({ width: `${Math.ceil(textWidth + padding + 2)}px` });
}

/** Author line: optional model dot + colored name, then muted meta parts. */
interface WhoLine {
	model?: ModelName;
	label: string;
	error?: boolean;
	meta?: string[];
}

/** Draws an author line into parent and returns it. */
function renderWho(parent: HTMLElement, who: WhoLine): HTMLElement {
	const el = parent.createDiv({ cls: 'baton-who' });
	if (who.model) el.createSpan({ cls: `baton-dot baton-dot-${who.model}` });
	el.createEl('b', {
		text: who.label,
		cls: who.model ? `baton-name-${who.model}` : '',
	});
	if (who.error) {
		el.createSpan({ text: '·' });
		el.createEl('b', { text: 'Error', cls: 'baton-error-text' });
	}
	for (const part of who.meta ?? []) el.createSpan({ text: `· ${part}` });
	return el;
}

/** Put each rendered table in a bordered box that scrolls sideways if it must. */
function wrapTables(body: HTMLElement): void {
	body.querySelectorAll('table').forEach((table) => {
		const wrap = createDiv({ cls: 'baton-table-wrap' });
		table.replaceWith(wrap);
		wrap.appendChild(table);
	});
}

/** 850 ms → "0.9s", 12_300 ms → "12s", 75_000 ms → "1m 15s". */
function formatDuration(ms: number): string {
	const seconds = ms / 1000;
	if (seconds < 10) return `${seconds.toFixed(1)}s`;
	if (seconds < 60) return `${Math.floor(seconds)}s`;
	return `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
}

/** Asks before discarding the current session; runs onConfirm only on "New session". */
class ConfirmNewSessionModal extends Modal {
	constructor(
		app: App,
		private readonly onConfirm: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle('Start a new session?');
		this.contentEl.createEl('p', {
			text: 'The current conversation will be cleared from this panel. Its transcript is already saved.',
		});
		new Setting(this.contentEl)
			.addButton((b) =>
				b.setButtonText('Cancel').onClick(() => this.close()),
			)
			.addButton((b) =>
				b
					.setButtonText('New session')
					.setCta()
					.onClick(() => {
						this.close();
						this.onConfirm();
					}),
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** The chat panel in the right sidebar. */
export class BatonView extends ItemView {
	private session: Session;
	private turns = 0;
	private lastModel: ModelName | null = null;
	private messagesEl!: HTMLDivElement;
	private input!: TextAreaComponent;
	/** Dropped files waiting for the next message, and the row that shows them. */
	private dropped: DroppedFile[] = [];
	private droppedEl!: HTMLDivElement;
	private model!: DropdownComponent;
	private variant!: DropdownComponent;
	/** The models each provider offers. */
	private variants: Record<ModelName, ModelOption[]> = {
		...FALLBACK_MODELS,
	};
	private variantPicker!: HTMLDivElement;
	private effort!: DropdownComponent;
	private effortPicker!: HTMLDivElement;
	private slashMenu!: SlashMenu;
	/** The model picked for each provider, once the user picks one. */
	private chosenVariant: Partial<Record<ModelName, string>> = {};
	private modelDot!: HTMLSpanElement;
	private goButton!: ButtonComponent;
	private escHint!: HTMLSpanElement;
	private newButton!: ButtonComponent;
	private busy = false;
	private cancelled = false;
	private originalMinSize: [number, number] | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly vaultFolder: string,
	) {
		super(leaf);
		this.session = this.newSession();
	}

	/** A fresh Session for this vault. */
	private newSession(): Session {
		return new Session(this.vaultFolder, this.app.vault.configDir);
	}

	/** Obsidian's ID for this view type. */
	getViewType(): string {
		return VIEW_ID;
	}

	/** Title shown on the view's tab. */
	getDisplayText(): string {
		return 'Baton';
	}

	/** Icon shown on the view's tab (the Baton glyph). */
	getIcon(): string {
		return 'baton';
	}

	/** Builds the panel (messages, input, pickers, buttons) and raises the window's minimum width. */
	protected async onOpen(): Promise<void> {
		// Stop the window from shrinking below what Baton needs (chat-only mode included).
		const win = getElectronWindow();
		if (win) {
			this.originalMinSize = win.getMinimumSize();
			win.setMinimumSize(
				Math.max(MIN_WINDOW_WIDTH, this.originalMinSize[0]),
				this.originalMinSize[1],
			);
		}

		this.contentEl.empty();
		this.contentEl.addClass('baton-view');

		this.messagesEl = this.contentEl.createDiv({ cls: 'baton-messages' });
		this.messagesEl.setAttr('role', 'log');

		const inputArea = this.contentEl.createDiv({ cls: 'baton-input' });
		const slashArea = inputArea.createDiv({ cls: 'baton-slash-area' });
		this.droppedEl = inputArea.createDiv({ cls: 'baton-files' });
		this.renderDropped();
		this.registerDrop();
		this.input = new TextAreaComponent(inputArea).setPlaceholder(
			'Ask something… Type / for commands, Shift+Enter for a new line',
		);
		this.input.inputEl.addClass('baton-textarea');
		this.input.inputEl.rows = 3;
		this.slashMenu = new SlashMenu(slashArea, this.input.inputEl, () =>
			listSkills(resolveRoot(this.vaultFolder)),
		);
		this.registerDomEvent(this.input.inputEl, 'input', () =>
			this.slashMenu.update(),
		);
		this.registerDomEvent(this.input.inputEl, 'blur', () =>
			this.slashMenu.close(),
		);
		this.registerDomEvent(this.input.inputEl, 'keydown', (e) => {
			if (this.slashMenu.handleKey(e)) return;
			if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
				e.preventDefault();
				void this.send();
			} else if (e.key === 'Escape' && this.busy) {
				e.preventDefault();
				this.cancel();
			}
		});

		// One row: what runs (model, version, effort), then actions, then Go.
		const controls = inputArea.createDiv({ cls: 'baton-controls' });
		const actions = controls;

		const picker = controls.createDiv({ cls: 'baton-picker' });
		this.modelDot = picker.createSpan({ cls: 'baton-dot' });
		this.model = new DropdownComponent(picker).onChange(() => {
			this.updateModelDot();
			this.fillVariants();
		});
		for (const [name, label] of Object.entries(MODEL_LABELS)) {
			this.model.addOption(name, label);
		}
		this.model.selectEl.addClass('baton-select');
		this.updateModelDot();

		this.variantPicker = controls.createDiv({ cls: 'baton-picker' });
		this.variant = new DropdownComponent(this.variantPicker).onChange(
			(id) => {
				this.chosenVariant[this.model.getValue() as ModelName] = id;
				this.fillEfforts();
			},
		);
		this.variant.selectEl.addClass('baton-select');
		this.variant.selectEl.setAttr('aria-label', 'Model version');

		this.effortPicker = controls.createDiv({ cls: 'baton-picker' });
		this.effortPicker.setAttr('title', 'Effort: how hard the model thinks');
		this.effort = new DropdownComponent(this.effortPicker);
		this.effort.selectEl.addClass('baton-select');
		this.fillVariants();

		for (const select of [
			this.model.selectEl,
			this.variant.selectEl,
			this.effort.selectEl,
		]) {
			this.registerDomEvent(select, 'change', () => fitSelect(select));
			fitSelect(select);
		}
		this.effort.selectEl.setAttr('aria-label', 'Effort');

		new ButtonComponent(actions)
			.setIcon('folder-input')
			.setTooltip('Link folder')
			.setClass('baton-btn')
			.setClass('baton-icon-btn')
			.onClick(() => void linkFolder(this.vaultFolder));
		this.newButton = new ButtonComponent(actions)
			.setIcon('message-square-plus')
			.setTooltip('New session')
			.setClass('baton-btn')
			.setClass('baton-icon-btn')
			.onClick(() => this.startNewSession());

		actions.createSpan({ cls: 'baton-spacer' });
		this.escHint = actions.createSpan({ cls: 'baton-esc', text: 'Esc' });
		this.goButton = new ButtonComponent(actions)
			.setClass('baton-btn')
			.setClass('baton-go')
			.onClick(() => (this.busy ? this.cancel() : void this.send()));
		this.renderGo();
		void this.loadModels('claude', listClaudeModels);
		void this.loadModels('gemini', listGeminiModels);
	}

	/** Lets files be dropped anywhere on the panel. Other drags (text, notes) keep their normal behavior. */
	private registerDrop(): void {
		const hasFiles = (e: DragEvent) =>
			e.dataTransfer?.types.includes('Files') ?? false;
		const highlight = (on: boolean) =>
			this.contentEl.toggleClass('is-dropping', on);

		this.registerDomEvent(this.contentEl, 'dragover', (e) => {
			if (!hasFiles(e)) return;
			e.preventDefault();
			e.stopPropagation();
			e.dataTransfer!.dropEffect = 'copy';
			highlight(true);
		});
		this.registerDomEvent(this.contentEl, 'dragleave', (e) => {
			if (!this.contentEl.contains(e.relatedTarget as Node | null)) {
				highlight(false);
			}
		});
		this.registerDomEvent(this.contentEl, 'drop', (e) => {
			highlight(false);
			if (!hasFiles(e)) return;
			e.preventDefault();
			e.stopPropagation();
			void this.addDropped(Array.from(e.dataTransfer!.files));
		});
	}

	/** Reads dropped files into memory and shows them above the input. They're saved to disk on send. */
	private async addDropped(files: File[]): Promise<void> {
		const folder = getDroppedFolder(
			this.vaultFolder,
			this.app.workspace.getActiveFile()?.path,
		);
		for (const file of files) {
			if (!isReadable(file.name)) {
				new Notice(
					`Can’t attach “${file.name}”. Only images (PNG, JPG, GIF, WebP) and PDFs work with both models.`,
				);
				continue;
			}
			try {
				const data = await file.arrayBuffer();
				this.dropped.push({ name: file.name, data, folder });
			} catch (error) {
				new Notice(`Couldn’t read “${file.name}”: ${String(error)}`);
			}
		}
		this.renderDropped();
		this.input.inputEl.focus();
	}

	/** Redraws the waiting files, each with a remove button. Hidden when there are none. */
	private renderDropped(): void {
		this.droppedEl.empty();
		this.droppedEl.toggle(this.dropped.length > 0);
		for (const file of this.dropped) {
			const chip = this.droppedEl.createDiv({ cls: 'baton-file' });
			chip.createSpan({ cls: 'baton-file-name', text: file.name });
			chip.setAttr('title', file.name);
			const remove = chip.createEl('button', {
				cls: 'baton-file-remove',
				attr: { 'aria-label': `Remove ${file.name}` },
			});
			setIcon(remove, 'x');
			remove.addEventListener('click', () => {
				this.dropped = this.dropped.filter((f) => f !== file);
				this.renderDropped();
			});
		}
	}

	/** Replaces a provider's fallback list with the models its CLI reports. Keeps the fallback if that fails. */
	private async loadModels(
		provider: ModelName,
		list: () => Promise<ModelOption[]>,
	): Promise<void> {
		try {
			const models = await list();
			if (models.length === 0) return;
			this.variants[provider] = models;
		} catch {
			return; // Sending a message shows what's wrong with the CLI.
		}
		if (this.model.getValue() === provider) this.fillVariants();
	}

	/** The selected provider's model: the user's pick, or else the CLI's default (the first one if it doesn't say). */
	private currentVariant(): ModelOption {
		const provider = this.model.getValue() as ModelName;
		const models = this.variants[provider];
		return (
			models.find((m) => m.id === this.chosenVariant[provider]) ??
			models.find((m) => m.isDefault) ??
			models[0]!
		);
	}

	/** Rebuilds the version dropdown for the selected provider. */
	private fillVariants(): void {
		const models = this.variants[this.model.getValue() as ModelName];
		this.variant.selectEl.empty();
		for (const { id, label } of models) this.variant.addOption(id, label);
		this.variant.setValue(this.currentVariant().id);
		fitSelect(this.variant.selectEl);
		this.fillEfforts();
	}

	/** Rebuilds the effort dropdown with what the selected model accepts. Keeps the current pick if it still fits. */
	private fillEfforts(): void {
		const { efforts } = this.currentVariant();
		const picked = this.effort.getValue();
		this.effort.selectEl.empty();
		this.effort.addOption('', 'Effort');
		for (const [id, label] of Object.entries(EFFORT_LABELS)) {
			if (efforts.includes(id)) this.effort.addOption(id, label);
		}
		this.effort.setValue(efforts.includes(picked) ? picked : '');
		this.effortPicker.toggle(efforts.length > 0);
		fitSelect(this.effort.selectEl);
	}

	/** Stops a running turn, since its Stop button is going away, and restores the window's original minimum size. */
	protected async onClose(): Promise<void> {
		this.cancel();
		const win = getElectronWindow();
		if (win && this.originalMinSize) {
			win.setMinimumSize(...this.originalMinSize);
		}
	}

	/** Colors the picker's dot and the panel's accent for the selected model. */
	private updateModelDot(): void {
		const model = this.model.getValue() as ModelName;
		this.modelDot.className = `baton-dot baton-dot-${model}`;
		this.contentEl.dataset.model = model;
	}

	/** Go (accent) when idle; Stop (neutral, square icon) while a turn runs. */
	private renderGo(): void {
		const btn = this.goButton.buttonEl;
		btn.empty();
		btn.toggleClass('is-stop', this.busy);
		this.escHint.toggle(false);
		const action = !this.busy
			? 'Send (Enter)'
			: this.cancelled
				? 'Stopping…'
				: 'Stop (Esc)';
		btn.setAttr('title', action);
		btn.setAttr('aria-label', action);
		if (this.busy) {
			setIcon(btn.createSpan({ cls: 'baton-stop-icon' }), 'square');
		} else {
			btn.setText('Go');
		}
		this.goButton.setDisabled(this.cancelled);
	}

	/** Starts the setup interview, with the other model if the selected one isn't installed. */
	async startSetup(): Promise<void> {
		if (this.busy) {
			new Notice('Type /setup when this answer is done.');
			return;
		}
		const selected = this.model.getValue() as ModelName;
		const other: ModelName = selected === 'claude' ? 'gemini' : 'claude';
		const isInstalled = (model: ModelName) =>
			findCli(model).then(
				() => true,
				() => false,
			);
		if (!(await isInstalled(selected)) && (await isInstalled(other))) {
			this.model.setValue(other);
			this.updateModelDot();
			this.fillVariants();
			fitSelect(this.model.selectEl);
		}
		this.input.setValue('/setup Get to know me');
		await this.send();
	}

	/** Stops the running turn, if there is one, by killing the CLI process. */
	cancel(): void {
		if (!this.busy || this.cancelled) return;
		this.cancelled = true;
		this.renderGo();
		this.session.cancelPrompt();
	}

	/** Sends the input to the selected model and renders the reply, error, or cancel. */
	private async send(): Promise<void> {
		const typed = this.input.getValue().trim();
		const files = this.dropped;
		if ((!typed && files.length === 0) || this.busy) return;

		let prompt: string;
		try {
			prompt = addFilesToPrompt(typed, files.map(saveDroppedFile));
		} catch (error) {
			new Notice(`Couldn’t save the dropped files: ${String(error)}`);
			return;
		}
		this.dropped = [];
		this.renderDropped();

		const model = this.model.getValue() as ModelName;
		const { id: variantId, label: variantLabel } = this.currentVariant();
		const effort = this.effort.getValue();
		const version = [
			...(variantId ? [variantLabel] : []),
			...(effort ? [effort] : []),
		];
		this.setBusy(true);
		this.input.setValue('');
		this.slashMenu.close();

		if (this.lastModel && this.lastModel !== model) {
			this.addHandoff(this.lastModel, model);
		}
		this.lastModel = model;

		const turn = this.messagesEl.createDiv({ cls: 'baton-turn' });
		this.addUser(
			turn,
			typed,
			files.map((f) => f.name),
		);
		const pending = this.addPending(turn, model);

		let record;
		try {
			record = await this.session.ask(
				model,
				prompt,
				variantId || undefined,
				effort || undefined,
				pending.setActivity,
			);
		} finally {
			pending.stop();
		}
		const took = formatDuration(pending.elapsedMs());
		this.turns++;
		const label = MODEL_LABELS[model];
		const reply = turn.createDiv({ cls: 'baton-reply' });
		const status = record.output.status;
		if (status === 'SUCCESS') {
			renderWho(reply, { model, label, meta: [...version, took] });
			const body = reply.createDiv({ cls: 'baton-body' });
			void MarkdownRenderer.render(
				this.app,
				record.output.response,
				body,
				'',
				this,
			).then(() => wrapTables(body));
		} else if (status === 'CANCELLED') {
			renderWho(reply, {
				model,
				label,
				meta: [...version, 'Cancelled', took],
			});
		} else {
			renderWho(reply, {
				model,
				label,
				error: true,
				meta: [...version, took],
			});
			reply.createDiv({
				cls: 'baton-error-body',
				text: record.output.response || 'Unknown error',
			});
		}
		this.scrollToEnd();
		this.setBusy(false);
		this.input.inputEl.focus();
	}

	/** Renders the user's message and the names of any attached files. */
	private addUser(
		turn: HTMLElement,
		text: string,
		fileNames: string[],
	): void {
		const el = turn.createDiv({ cls: 'baton-user' });
		renderWho(el, { label: 'You' });
		if (fileNames.length > 0) {
			const row = el.createDiv({ cls: 'baton-files' });
			for (const name of fileNames) {
				const chip = row.createDiv({ cls: 'baton-file' });
				chip.createSpan({ cls: 'baton-file-name', text: name });
			}
		}
		if (text) el.createDiv({ cls: 'baton-bubble', text });
		this.scrollToEnd();
	}

	/** Quiet divider when the next turn goes to a different model. */
	private addHandoff(from: ModelName, to: ModelName): void {
		const el = this.messagesEl.createDiv({ cls: 'baton-handoff' });
		el.setAttr('role', 'separator');
		el.createSpan({ cls: 'baton-rule' });
		el.createSpan({ cls: `baton-dot baton-dot-${from}` });
		setIcon(el.createSpan({ cls: 'baton-handoff-arrow' }), 'arrow-right');
		el.createSpan({ cls: `baton-dot baton-dot-${to}` });
		const text = el.createSpan({ text: 'Handed to ' });
		text.createEl('b', {
			text: MODEL_LABELS[to],
			cls: `baton-name-${to}`,
		});
		el.createSpan({ cls: 'baton-rule' });
	}

	/**
	 * Placeholder while a turn runs: model-colored pulsing dots, what the model is doing, and a live timer.
	 * Also shows a notice with a Stop button every few minutes, since turns have no time limit.
	 */
	private addPending(
		turn: HTMLElement,
		model: ModelName,
	): {
		stop: () => void;
		elapsedMs: () => number;
		setActivity: (activity: Activity) => void;
	} {
		const start = performance.now();
		const el = turn.createDiv({ cls: 'baton-reply' });
		renderWho(el, { model, label: MODEL_LABELS[model] });
		const row = el.createDiv({ cls: 'baton-pending-row' });
		const dots = row.createSpan({ cls: `baton-dots baton-text-${model}` });
		for (let i = 0; i < 3; i++) dots.createSpan();
		const status = row.createSpan({ cls: 'baton-activity' });
		const action = status.createSpan({ cls: 'baton-action' });
		action.setAttr('role', 'status');
		const detail = status.createSpan({ cls: 'baton-detail' });
		let current: Activity;
		const setActivity = (activity: Activity) => {
			current = activity;
			action.setText(activity.action);
			detail.setText(activity.detail ?? '');
			detail.setAttr('title', activity.detail ?? '');
		};
		setActivity(THINKING);
		const timer = row.createSpan({ cls: 'baton-timer', text: '0.0s' });
		this.scrollToEnd();

		const tick = window.setInterval(() => {
			timer.setText(formatDuration(performance.now() - start));
		}, 100);
		let slowNotice: Notice | undefined;
		let slowText: ChildNode | null = null;
		const slowTick = window.setInterval(() => {
			const content = this.buildSlowNotice(
				model,
				performance.now() - start,
				current,
			);
			// Hiding one and showing another at the same moment loses both.
			const isShowing = slowText?.isConnected;
			slowText = content.firstChild;
			if (slowNotice && isShowing) slowNotice.setMessage(content);
			else slowNotice = new Notice(content, 0);
		}, SLOW_NOTICE_MS);
		let end: number | null = null;
		return {
			stop: () => {
				window.clearInterval(tick);
				window.clearInterval(slowTick);
				slowNotice?.hide();
				end ??= performance.now();
				el.remove();
			},
			elapsedMs: () => (end ?? performance.now()) - start,
			setActivity,
		};
	}

	/** Notice text saying that a model is still working and on what, with a Stop button. */
	private buildSlowNotice(
		model: ModelName,
		elapsedMs: number,
		{ action, detail }: Activity,
	): DocumentFragment {
		const minutes = Math.round(elapsedMs / 60_000);
		return createFragment((el) => {
			el.createDiv({
				text: `${MODEL_LABELS[model]} is still working (${minutes} min)`,
			});
			el.createDiv({
				cls: 'baton-notice-activity',
				text: detail ? `${action} ${detail}` : action,
			});
			el.createEl('button', { text: 'Stop' }).addEventListener(
				'click',
				() => this.cancel(),
			);
		});
	}

	/** Scrolls the messages to the newest one. */
	private scrollToEnd(): void {
		this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
	}

	/** New session button: asks to confirm, unless nothing has been said yet. */
	private startNewSession(): void {
		if (this.busy) return;
		if (this.turns === 0) {
			new Notice('Already a new session.');
			return;
		}
		new ConfirmNewSessionModal(this.app, () => this.resetSession()).open();
	}

	/** Swaps in a new Session and clears the panel. */
	private resetSession(): void {
		this.session = this.newSession();
		new Notice('New session started.');
		this.turns = 0;
		this.lastModel = null;
		this.messagesEl.empty();
		this.input.inputEl.focus();
	}

	/** Locks the controls while a turn runs and unlocks them after. */
	private setBusy(busy: boolean): void {
		this.busy = busy;
		this.cancelled = false;
		this.renderGo();
		this.newButton.setDisabled(busy);
		this.model.setDisabled(busy);
		this.variant.setDisabled(busy);
		this.effort.setDisabled(busy);
	}
}
