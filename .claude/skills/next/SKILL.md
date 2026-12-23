---
name: next
description: Say where the project stands and what to do next, with the exact message to send. Use at the start of a session, when the owner asks «أين وصلنا؟», «ما التالي؟», «ماذا أفعل الآن؟», or after a slice is merged.
argument-hint: "[phase or milestone]"
---

Tell the owner, in Arabic and on one screen, where the project stands and what the next step is. Read only; change nothing.

State right now:

- Branch and changes: !`git status --short --branch`
- Last commits: !`git log --oneline -8 || true`

Work it out from `docs/roadmap.md`, the slice files in `docs/slices/` that are not merged, and `docs/open-questions.md`. If a pull request is open and `gh` is available, check its state. When Git and a document disagree, Git is right: say which document is out of date.

Answer with:

1. **أين نحن**: the current milestone, what works today, and what is half done.
2. **ما يوقفنا**: only the open questions that block the next step, each with a recommendation. Leave the others out.
3. **الخطوة التالية**: one step, why it comes first, and the exact message to send for it in its own code block. Say whether to send it here or in a new session, and which model and effort to choose for it, from the table in `docs/process/claude-code.md`.

Order of preference: finish what is started, then answer what blocks, then build the next slice whose dependencies are merged, then write the next spec.
