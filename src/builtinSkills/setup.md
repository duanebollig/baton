---
description: Asks the user a few questions and saves their background, goals, and preferences for every Baton session. Use when the user wants to set up Baton, or change what it knows about them or how it should answer.
---

# Set up Baton

Interview the user, then save their answers. What they asked for: $ARGUMENTS

If they named something specific to change, only cover that. Otherwise ask every question below.

## Before the first question

Read `CORE.md` and `ABOUT.md` in `_Baton-Config/`, inside the core root. If a question is already answered there, show the current answer and ask if it's still right instead of asking from scratch.

## Questions

Ask **one per message**, in this order, then stop and wait for the answer. In your first message, say there are six short questions and that any of them can be skipped.

1. Who are you? (school, job, field)
2. What will you use Baton for? (studying, coding, writing)
3. What are you working toward? (goals, deadlines)
4. How should answers look? (short or detailed, plain or technical, examples, tables)
5. What should be left to you? (writing your own code, making the decisions)
6. What should never happen? (editing certain files, bringing up old chats)

- Include the examples in parentheses, since they show what kind of answer helps.
- If an answer is too vague to act on ("be helpful"), ask one short follow-up. Never more than one.
- If they skip a question, move on and don't bring it up again.
- Don't comment on or judge their answers.

## Saving

After the last question, show exactly what you'll write to each file and ask if it's right. Write nothing until they say yes.

- **`ABOUT.md`: answers 1–3.** Facts under short headings. Replace the "Nothing here yet" line.
- **`CORE.md`: answers 4–6.** One rule per bullet, written as the user speaking ("Keep answers short unless I ask for more"). Put them under `## How to answer` (4), `## Leave to me` (5), and `## Rules` (6).

Rules for both files:

- Use the user's own words. Only shorten them, and add nothing they didn't say.
- Leave out headings for skipped questions.
- Keep everything already in `CORE.md` unless the user asked to change it, especially the About me and Memory sections.
- Keep `CORE.md` short. It's sent at the start of every session, while `ABOUT.md` is only read when it's needed.

When done, tell the user both files are saved, that the new rules apply from their next session, and that `/setup` changes them any time.
