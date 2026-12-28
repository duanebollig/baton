# Baton

Chat with Claude and Gemini in one Obsidian conversation. When one model gets stuck, switch to the other: it gets everything said so far and picks up from there.

Baton runs the official command-line apps, Claude Code and Google's Antigravity CLI, already installed on your computer. You use your own accounts, and there's no API key to set up.

![A travel note next to a Baton chat. Claude says which day is too packed, the chat is handed to Gemini, and Gemini agrees and suggests a fix.](screenshot.png)

## What it does

- **Switches models mid-conversation.** The next model gets every turn it missed.
- **Follows your rules.** You write them once, and both models get them. Each project folder can add its own.
- **Remembers.** Models can save decisions and preferences to a memory file, and they're told to ask you first. Each session also starts with the end of your last one.
- **Reads images and PDFs.** Drag them into the chat.
- **Runs skills.** Type `/` to see your saved commands, or make new ones with `/create-skill`.
- **Connects to other tools** through MCP servers, set up once for both models.
- **Keeps everything as files.** Rules, memory, skills, and transcripts are plain text in your own folders.

## What you need

- Obsidian on macOS. Linux may work but is untested. Windows and mobile aren't supported.
- At least one of these, installed and signed in. You need both to switch between models.
    - [Claude Code](https://code.claude.com/docs/en/setup), with an Anthropic account that can use it
    - [Antigravity CLI](https://antigravity.google/product/antigravity-cli) (`agy`), with a Google account

Baton is free. Anthropic and Google set their own prices and limits, and your messages count toward them.

## Get started

1. Install Baton and turn it on.
2. Open the command palette and run **Baton: Initialize**. This creates two folders in your vault, `_Baton-Config` for Baton's settings and `Materials` for your files, then opens the chat.
3. Answer six short questions about you and how you like answers. You can skip any of them, and change them later with `/setup`.

To open the chat later, run **Baton: Open chat**.

If Baton can't find one of the apps, set its path in **Settings → Baton**.

## Rules for one project

Run `/create-relay` and name the project. Baton asks a few questions, then creates:

```
My Project/
├── RELAY.md      rules and facts for this folder only
└── Materials/    your files for it
```

Open that folder as its own vault and turn on Baton there. It uses that folder's `RELAY.md`, plus the rules from the folders above it. Folders next to each other never share rules.

## What's in `_Baton-Config`

| File               | What it's for                                                  |
| ------------------ | -------------------------------------------------------------- |
| `CORE.md`          | Your general rules, sent at the start of every session         |
| `ABOUT.md`         | Your background and goals, read only when an answer needs them |
| `Skills/`          | Your own `/` commands                                          |
| `.connectors.json` | MCP servers (optional, you create it)                          |
| `.memory.jsonl`    | What the models have saved about you                           |
| `.Transcripts/`    | Every conversation, one file per session                       |

Names that start with a dot are hidden in Obsidian.

## Connectors

To give both models an MCP server, create `_Baton-Config/.connectors.json`:

```json
{
	"mcpServers": {
		"my-server": { "command": "npx", "args": ["-y", "some-mcp-server"] },
		"my-remote-server": { "type": "http", "url": "https://example.com/mcp" }
	}
}
```

Names can only use letters, numbers, `-`, and `_`. Servers that need you to sign in through a browser are untested.

**Both models can use every tool in a connector without asking you**, so only add servers you trust. This file can hold keys, so don't share it.

## Privacy and safety

Read this before you use Baton with anything sensitive.

**What leaves your computer.** Baton has no server, no telemetry, and no ads. It starts the two apps, and they send data to Anthropic or Google. That includes your messages, your rules and memory, the end of your last session, and any files the model reads. When you switch models, the new one also gets what you said to the other. When you open the chat, Baton asks each app which models it has.

- Anthropic: [how Claude Code uses data](https://code.claude.com/docs/en/data-usage)
- Google: [Antigravity terms](https://antigravity.google/terms). By default, Google may use your conversations to improve its products, and its staff may review them. You can change this in Antigravity's settings.

**What the models can do without asking.** Both can read and edit your files and search the web. They can't run programs unless you turn on **Let models run commands** in Baton's settings:

|               | Claude                                                 | Gemini      |
| ------------- | ------------------------------------------------------ | ----------- |
| Off (default) | A few basic ones, like `ls`, `touch`, and `git status` | None        |
| On            | Also `git`, `python3`, and `make`                      | Any command |

Commands can change anything on your computer, not only your vault. Keep a backup of your vault either way.

**Files outside your vault.** Baton uses these:

- **The folder that holds `_Baton-Config`, and everything in it.** This can be above your vault, so several vaults can share the same rules and memory. The models can read and edit it.
- **Folders you link** with the Link folder button. The models can read and edit those too.
- **Your system's temporary folder**, where Antigravity runs. If you use connectors, a copy of `.connectors.json` goes there, readable only by you.
- **Your shell's startup files.** Baton starts your shell once to find where the two apps are installed.

**Your sign-in.** Baton never sees your passwords or login tokens. You sign in through each company's own app.

## Troubleshooting

- **"Couldn't find Claude Code" or "Antigravity":** run `which claude` or `which agy` in a terminal, then paste the path into **Settings → Baton**.
- **"Not logged in":** run `claude` or `agy` in a terminal and sign in.
- **New rules aren't used:** start a new session. Rules load at the start of each one.

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/duanebollig/baton/issues) on GitHub.

## License

[0BSD](LICENSE). Baton is an independent project. It isn't made, endorsed, or supported by Anthropic, Google, or Obsidian.
