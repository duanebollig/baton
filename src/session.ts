import { askClaude } from "./claude";
import { askGemini } from "./gemini";
import { ModelName, PromptRecord } from "./types";

export class Session {
    private records: PromptRecord[] = [];
    private sessionIds: Partial<Record<ModelName, string>> = {};
    private readonly vaultPath: string;

    constructor(vaultPath: string) {
        this.vaultPath = vaultPath;
    }

    public getVaultPath(): string {
        return this.vaultPath;
    }

    public async ask(model: ModelName, prompt: string): Promise<PromptRecord> {
        let response: PromptRecord;
        switch (model) {
            case 'claude':
                response = await askClaude(prompt, this.vaultPath, this.sessionIds[model]);
                break;
            case 'gemini':
                response = await askGemini(prompt, this.sessionIds[model]);
                break;
        }
        this.records.push(response);
        this.setSessionId(model, response);
        return response;
    }
    private setSessionId(model: ModelName, response: PromptRecord): void {
        if (!this.sessionIds[model]) {
            this.sessionIds[model] = response.output.sessionId;
        }
    }
}