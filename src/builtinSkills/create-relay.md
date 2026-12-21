---
description: Writes a RELAY.md instruction file for a vault folder, holding rules and context that apply only there. Use when the user wants a note format, course info, or rules for one vault or area.
---

# Create a relay

A relay is a `RELAY.md` file: instructions for one folder. The user's request: $ARGUMENTS

## How Baton reads relays

- Baton starts at the open vault's folder and climbs up to the core root (the folder holding `_Baton-Config/`).
- It loads `CORE.md` first, then each `RELAY.md` on the way down, ending with the open vault's own. More specific files come later.
- A `RELAY.md` inside a subfolder of the open vault is **not** read. Put it in a folder that is opened as its own vault, or in a folder above one.

## Steps

1. Find the target folder from the request. If it's unclear, ask which folder.
2. Read `CORE.md` and every `RELAY.md` between the core root and the target folder. Don't repeat anything they already say.
3. Ask only what's missing: what's different about this folder (course or project facts, note format, rules that differ from the general ones).
4. Write `RELAY.md` (exact name and case) in the target folder. If one exists, show the change and ask before overwriting.

## Rules for the file

- Only what applies to this folder and below. General rules belong in `CORE.md`.
- Facts and rules, not explanations: short headings and bullet points.
- No frontmatter needed.

When done, tell the user the path and which vaults will load it.
