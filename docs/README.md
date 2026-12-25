# Documents

Each fact lives in one place. If two files disagree, the one higher in this table wins; fix the other.

| Folder or file | Holds | Changes when |
| --- | --- | --- |
| [decisions.md](decisions.md) | What the owner decided | The owner decides |
| [product/approved-features.ar.md](product/approved-features.ar.md) | The approved Arabic wording of the 144 features | Never |
| [product/features.md](product/features.md) | The same features in English with IDs | A feature decision |
| [product/vision.md](product/vision.md) | What Nawaina is, its promises, its people | Rarely |
| [product/brand.md](product/brand.md) | How Nawaina looks, and the rules for using its logo, colours and typeface | The owner decides |
| [domain/](domain/README.md) | Numbered rules of behaviour, glossary, legal constraints | A decision, or a spec that reveals a gap |
| [open-questions.md](open-questions.md) | What is not decided or verified | A question appears or is answered |
| [architecture/](architecture/README.md) | Qualities the system must have, and technical decisions | A technical decision |
| [SECURITY.md](SECURITY.md) | What we protect, from whom, by which rule, and how to report a hole | A spec meets a new attacker, or the owner accepts a risk |
| [roadmap.md](roadmap.md) | Build order and status | A slice is merged |
| [specs/](specs/README.md) | The behaviour of one feature in detail | Before building it |
| [slices/](slices/README.md) | One buildable piece, its criteria and its notes | While building it |
| [process/workflow.md](process/workflow.md) | How work gets done | The process fails or a better way is proven |
| [process/claude-code.md](process/claude-code.md) | How Claude Code is set up here and why, with sources | A new model or a changed setup |
| [guide/claude-code-guide.ar.md](guide/claude-code-guide.ar.md) | The owner's guide, in Arabic | The workflow or the skills change |
| [research/](research/README.md) | Evidence behind the rules, as of December 2026 | Never; new research is a new file |
| [backlog.md](backlog.md) | Work noticed and left for later | Any time |

## Writing

- English, except the approved features, the research reports and the owner's guide.
- Write what the code cannot show: reasons, rules, decisions, constraints. Do not describe folders, functions or tables that can be read.
- Say why beside every rule. A rule without a reason is applied in the wrong places or ignored.
- Cite IDs (F, INV, RIDE, Q, L, D, ADR) instead of repeating text.
- Mark certainty: **A** approved, **P** proposed, **C** constraint, with the date for anything from outside.
- Delete what is no longer true. Git keeps the history.
