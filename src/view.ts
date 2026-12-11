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
} from 'obsidian';
import { linkFolder } from './linkFolder';
import { Session } from './session';
import { ModelName } from './types';

export const VIEW_ID = 'baton-view';

const MODEL_LABELS: Record<ModelName, string> = {
	claude: 'Claude',
	gemini: 'Gemini',
};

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
	private messagesEl!: HTMLDivElement;
	private input!: TextAreaComponent;
	private model!: DropdownComponent;
	private goButton!: ButtonComponent;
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

		const inputArea = this.contentEl.createDiv({ cls: 'baton-input' });
		this.input = new TextAreaComponent(inputArea).setPlaceholder(
			'Ask something… (Enter to send, Shift+Enter for a new line)',
		);
		this.input.inputEl.addClass('baton-textarea');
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
		this.model = new DropdownComponent(controls);
		for (const [name, label] of Object.entries(MODEL_LABELS)) {
			this.model.addOption(name, label);
		}
		const buttons = controls.createDiv({ cls: 'baton-buttons' });
		new ButtonComponent(buttons)
			.setIcon('link')
			.setTooltip('Link a folder into this vault')
			.onClick(() => void linkFolder(this.vaultPath));
		this.newButton = new ButtonComponent(buttons)
			.setButtonText('New session')
			.onClick(() => this.startNewSession());
		this.goButton = new ButtonComponent(buttons)
			.setButtonText('Go')
			.setCta()
			.onClick(() => (this.busy ? this.cancel() : void this.send()));
	}

	/** Stop button / Esc while a turn is running: kills the CLI process. */
	private cancel(): void {
		if (!this.busy || this.cancelled) return;
		this.cancelled = true;
		this.goButton.setButtonText('Stopping…').setDisabled(true);
		this.session.cancelPrompt();
	}

	private async send(): Promise<void> {
		const prompt = this.input.getValue().trim();
		if (!prompt || this.busy) return;

		const model = this.model.getValue() as ModelName;
		this.setBusy(true);
		this.input.setValue('');

		this.addMessage('user', 'You', prompt);
		const pending = this.addMessage(
			'model',
			MODEL_LABELS[model],
			'Thinking…',
		);

		const record = await this.session.ask(model, prompt);
		this.turns++;
		pending.remove();
		if (record.output.status === 'SUCCESS') {
			this.addMessage(
				'model',
				MODEL_LABELS[model],
				record.output.response,
			);
		} else if (record.output.status === 'CANCELLED') {
			this.addMessage('error', MODEL_LABELS[model], 'Cancelled.');
		} else {
			this.addMessage(
				'error',
				`${MODEL_LABELS[model]} · error`,
				record.output.response || 'Unknown error',
			);
		}
		this.setBusy(false);
		this.input.inputEl.focus();
	}

	private addMessage(
		kind: 'user' | 'model' | 'error',
		author: string,
		text: string,
	): HTMLDivElement {
		const el = this.messagesEl.createDiv({
			cls: `baton-message baton-message-${kind}`,
		});
		el.createDiv({ cls: 'baton-author', text: author });
		const body = el.createDiv({ cls: 'baton-body' });
		if (kind === 'model') {
			void MarkdownRenderer.render(this.app, text, body, '', this);
		} else {
			body.setText(text);
		}
		this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
		return el;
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
		this.messagesEl.empty();
		this.input.inputEl.focus();
	}

	private setBusy(busy: boolean): void {
		this.busy = busy;
		this.cancelled = false;
		this.goButton.setButtonText(busy ? 'Stop' : 'Go').setDisabled(false);
		this.newButton.setDisabled(busy);
		this.model.setDisabled(busy);
	}
}
