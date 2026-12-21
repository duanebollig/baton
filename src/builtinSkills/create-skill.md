---
description: Creates a new Baton skill from what the user describes or from something in this conversation. Use when the user wants to make, save, or turn a workflow or format into a reusable skill.
---

# Create a skill

A Baton skill is one Markdown file in the user Skills folder named in the skills index (`_Baton-Config/Skills/`). The filename is the skill's name: `Skills/note-format.md` runs as `/note-format`.

## Steps

1. Work out what the skill should do from the user's request: $ARGUMENTS. If it points at something from this conversation ("what we just did"), use that. Ask one short question only if the purpose or the output format is unclear.
2. Pick a short kebab-case name (`lab-report`, not `LabReportSkill`). If a file with that name already exists in the Skills folder, ask before overwriting it.
3. Write the file in this exact format:

```
---
description: <What it does, starting with a verb>. Use when <the situations it fits>.
---

# <Title>

<Instructions the model follows when the skill runs: the format, the steps, the rules, one short example if it helps.>
```

## Rules for the file

- `---` must be the very first line. The description must stay on one line: Baton reads only single-line `key: value` fields.
- The description is all the model sees until the skill runs, so it must say both what the skill does and when to use it.
- The body is instructions, not a summary. Write it so a model that has never seen this conversation can follow it.
- Use `$ARGUMENTS` where the user's request should go (for example, "Make notes on $ARGUMENTS"). If it's left out, Baton adds the request at the end.
- Keep it short. One skill does one job.

When done, tell the user the file path and the command (`/name`).
