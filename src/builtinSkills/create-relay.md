---
description: Sets up a folder for a course, project, or area, with its own instructions (RELAY.md) and a Materials folder. Use when the user wants to start a new course or project, or wants a note format, facts, or rules that apply to only one folder.
---

# Create a relay

A relay is a folder with its own instructions for Baton. The user's request: $ARGUMENTS

```
<Folder>/
├── RELAY.md      instructions for this folder only
└── Materials/    the user's files for it
```

## How Baton reads relays

- Each relay folder is opened as its own Obsidian vault. Baton starts at the open vault's folder and climbs up to the core root (the folder holding `_Baton-Config/`).
- It loads `CORE.md` first, then each `RELAY.md` on the way down, ending with the open vault's own. More specific files come later.
- Folders next to each other never see each other's relay. Only a folder above is shared.
- So a `RELAY.md` in a subfolder does nothing until that subfolder is opened as a vault.

## Steps

1. Work out the folder's name and where it goes. If it already exists, use it. If it's new, put it next to similar folders (a new course goes beside the other courses), always inside the core root. Ask only if the place is unclear.
2. Read `CORE.md` and every `RELAY.md` in the folders above the target. Don't repeat anything they already say. Don't read or copy from a neighboring folder's relay unless the user asks.
3. Ask only what's missing, in one message: what this folder is for, any facts to know, the note format, and rules that differ from the general ones. The user can skip any of it.
4. Show the folder's path and the `RELAY.md` text, and ask if it's right. Create nothing until they say yes.
5. Create what's missing: the folder, `RELAY.md` (exact name and case), and `Materials/`. If you can't make an empty folder, write a one-line `.keep` file inside it. Never replace an existing `RELAY.md` without showing the change first, and leave everything else in the folder alone.

## Rules for the file

- Only what applies to this folder and below. General rules belong in `CORE.md`.
- Only what the user said. Facts and rules, not explanations: short headings and bullet points.
- No frontmatter needed.

## When done

Tell the user the path, and that two steps are left to start using it:

1. In Obsidian, choose "Open folder as vault" and pick the new folder.
2. Install and turn on Baton in that vault.

Skip these if the folder is the vault that's open now.
