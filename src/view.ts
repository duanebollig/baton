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
import { execFile } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import { linkFolder } from './linkFolder';
import { Session } from './session';
import { ModelName } from './types';

export const VIEW_ID = 'baton-view';

const MODEL_LABELS: Record<ModelName, string> = {
	claude: 'Claude',
	gemini: 'Gemini',
};

/** '' = no --model flag (the CLI's own default). */
const DEFAULT_MODEL = '';

const CLAUDE_MODELS: [string, string][] = [
	[DEFAULT_MODEL, 'Default'],
	['opus', 'Opus'],
	['sonnet', 'Sonnet'],
	['haiku', 'Haiku'],
	['fable', 'Fable'],
];

/** Used until `agy models` answers (or if it fails). */
const GEMINI_FALLBACK: [string, string][] = [
	[DEFAULT_MODEL, 'Default'],
	['gemini-4-hydrogen-low', 'Hydrogen (Low)'],
	['gemini-4-hydrogen-medium', 'Hydrogen (Medium)'],
	['gemini-4-hydrogen-high', 'Hydrogen (High)'],
	['gemini-4-hydrogen-xhigh', 'Hydrogen (XHigh)'],
];

/** Reads `agy models` ("id<TAB>Label" per line) so new models show up on their own. */
function fetchGeminiModels(): Promise<[string, string][] | null> {
	const agy = path.join(os.homedir(), '.local', 'bin', 'agy');
	return new Promise((resolve) => {
		execFile(agy, ['models'], { timeout: 30_000 }, (err, stdout) => {
			if (err) return resolve(null);
			const models = stdout
				.split('\n')
				.map((line) => line.split('\t'))
				.filter((parts) => parts.length === 2 && parts[0]?.trim())
				.map(([id, label]): [string, string] => [
					(id ?? '').trim(),
					(label ?? '').trim().replace(/^Gemini \d+ /, ''),
				]);
			resolve(
				models.length ? [[DEFAULT_MODEL, 'Default'], ...models] : null,
			);
		});
	});
}

/** Author line: optional model dot + colored name, then muted meta parts. */
interface WhoLine {
	model?: ModelName;
	label: string;
	error?: boolean;
	meta?: string[];
}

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

export class BatonView extends ItemView {
	private session: Session;
	private turns = 0;
	private lastModel: ModelName | null = null;
	private messagesEl!: HTMLDivElement;
	private input!: TextAreaComponent;
	private model!: DropdownComponent;
	private variant!: DropdownComponent;
	private variants: Record<ModelName, [string, string][]> = {
		claude: CLAUDE_MODELS,
		gemini: GEMINI_FALLBACK,
	};
	/** Remembers the variant picked for each provider. */
	private chosenVariant: Record<ModelName, string> = {
		claude: DEFAULT_MODEL,
		gemini: DEFAULT_MODEL,
	};
	private modelDot!: HTMLSpanElement;
	private goButton!: ButtonComponent;
	private escHint!: HTMLSpanElement;
	private newButton!: ButtonComponent;
	private busy = false;
	private cancelled = false;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly vaultPath: string,
	) {
		super(leaf);
		this.session = this.newSession();
	}

	private newSession(): Session {
		return new Session(this.vaultPath, this.app.vault.configDir);
	}

	getViewType(): string {
		return VIEW_ID;
	}

	getDisplayText(): string {
		return 'Baton';
	}

	getIcon(): string {
		return 'message-square';
	}

	protected async onOpen(): Promise<void> {
		this.contentEl.empty();
		this.contentEl.addClass('baton-view');

		this.messagesEl = this.contentEl.createDiv({ cls: 'baton-messages' });
		this.messagesEl.setAttr('role', 'log');

		const inputArea = this.contentEl.createDiv({ cls: 'baton-input' });
		this.input = new TextAreaComponent(inputArea).setPlaceholder(
			'Ask something… Enter to send, Shift+Enter for a new line',
		);
		this.input.inputEl.addClass('baton-textarea');
		this.input.inputEl.rows = 3;
		this.registerDomEvent(this.input.inputEl, 'keydown', (e) => {
			if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
				e.preventDefault();
				void this.send();
			} else if (e.key === 'Escape' && this.busy) {
				e.preventDefault();
				this.cancel();
			}
		});

		const controls = inputArea.createDiv({ cls: 'baton-controls' });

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

		const variantPicker = controls.createDiv({ cls: 'baton-picker' });
		this.variant = new DropdownComponent(variantPicker).onChange((id) => {
			this.chosenVariant[this.model.getValue() as ModelName] = id;
		});
		this.variant.selectEl.addClass('baton-select');
		this.variant.selectEl.setAttr('aria-label', 'Model version');
		this.fillVariants();
		void fetchGeminiModels().then((models) => {
			if (!models) return;
			this.variants.gemini = models;
			if (this.model.getValue() === 'gemini') this.fillVariants();
		});

		new ButtonComponent(controls)
			.setIcon('folder-input')
			.setTooltip('Link folder')
			.setClass('baton-btn')
			.setClass('baton-icon-btn')
			.onClick(() => void linkFolder(this.vaultPath));
		this.newButton = new ButtonComponent(controls)
			.setIcon('message-square-plus')
			.setTooltip('New session')
			.setClass('baton-btn')
			.setClass('baton-icon-btn')
			.onClick(() => this.startNewSession());

		controls.createSpan({ cls: 'baton-spacer' });
		this.escHint = controls.createSpan({ cls: 'baton-esc', text: 'Esc' });
		this.goButton = new ButtonComponent(controls)
			.setClass('baton-btn')
			.setClass('baton-go')
			.onClick(() => (this.busy ? this.cancel() : void this.send()));
		this.renderGo();
	}

	/** Rebuilds the version dropdown for the selected provider. */
	private fillVariants(): void {
		const model = this.model.getValue() as ModelName;
		const select = this.variant.selectEl;
		select.empty();
		for (const [id, label] of this.variants[model]) {
			this.variant.addOption(id, label);
		}
		const chosen = this.chosenVariant[model];
		const known = this.variants[model].some(([id]) => id === chosen);
		this.variant.setValue(known ? chosen : DEFAULT_MODEL);
	}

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
		this.escHint.toggle(this.busy);
		if (this.busy) {
			setIcon(btn.createSpan({ cls: 'baton-stop-icon' }), 'square');
			btn.createSpan({ text: this.cancelled ? 'Stopping…' : 'Stop' });
		} else {
			btn.setText('Go');
		}
		this.goButton.setDisabled(this.cancelled);
	}

	/** Stop button / Esc while a turn is running: kills the CLI process. */
	private cancel(): void {
		if (!this.busy || this.cancelled) return;
		this.cancelled = true;
		this.renderGo();
		this.session.cancelPrompt();
	}

	private async send(): Promise<void> {
		const prompt = this.input.getValue().trim();
		if (!prompt || this.busy) return;

		const model = this.model.getValue() as ModelName;
		const variantId = this.variant.getValue();
		const variantLabel =
			this.variants[model].find(([id]) => id === variantId)?.[1] ?? '';
		const version = variantId === DEFAULT_MODEL ? [] : [variantLabel];
		this.setBusy(true);
		this.input.setValue('');

		if (this.lastModel && this.lastModel !== model) {
			this.addHandoff(this.lastModel, model);
		}
		this.lastModel = model;

		const turn = this.messagesEl.createDiv({ cls: 'baton-turn' });
		this.addUser(turn, prompt);
		const pending = this.addPending(turn, model);

		let record;
		try {
			record = await this.session.ask(
				model,
				prompt,
				variantId || undefined,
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

	private addUser(turn: HTMLElement, text: string): void {
		const el = turn.createDiv({ cls: 'baton-user' });
		renderWho(el, { label: 'You' });
		el.createDiv({ cls: 'baton-bubble', text });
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

	/** Placeholder while a turn runs: model-colored pulsing dots + a live timer. */
	private addPending(
		turn: HTMLElement,
		model: ModelName,
	): { stop: () => void; elapsedMs: () => number } {
		const start = performance.now();
		const el = turn.createDiv({ cls: 'baton-reply' });
		renderWho(el, { model, label: MODEL_LABELS[model] });
		const row = el.createDiv({ cls: 'baton-pending-row' });
		const dots = row.createSpan({ cls: `baton-dots baton-text-${model}` });
		for (let i = 0; i < 3; i++) dots.createSpan();
		row.createSpan({ text: 'Thinking' }).setAttr('role', 'status');
		const timer = row.createSpan({ cls: 'baton-timer', text: '0.0s' });
		this.scrollToEnd();

		const tick = window.setInterval(() => {
			timer.setText(formatDuration(performance.now() - start));
		}, 100);
		let end: number | null = null;
		return {
			stop: () => {
				window.clearInterval(tick);
				end ??= performance.now();
				el.remove();
			},
			elapsedMs: () => (end ?? performance.now()) - start,
		};
	}

	private scrollToEnd(): void {
		this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
	}

	private startNewSession(): void {
		if (this.busy) return;
		if (this.turns === 0) {
			new Notice('Already a new session.');
			return;
		}
		new ConfirmNewSessionModal(this.app, () => this.resetSession()).open();
	}

	private resetSession(): void {
		this.session = this.newSession();
		new Notice('New session started.');
		this.turns = 0;
		this.lastModel = null;
		this.messagesEl.empty();
		this.input.inputEl.focus();
	}

	private setBusy(busy: boolean): void {
		this.busy = busy;
		this.cancelled = false;
		this.renderGo();
		this.newButton.setDisabled(busy);
		this.model.setDisabled(busy);
		this.variant.setDisabled(busy);
	}
}
