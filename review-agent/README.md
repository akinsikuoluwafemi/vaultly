# review-agent

An AI code reviewer for Vaultly. A model + tools (`read_file`, `search`) + a loop:
Claude asks to read files, our code runs the tool and feeds results back, until it
calls `report` with its findings. Tool limits (no secrets, no escaping the repo) are
enforced in `runTool`, not in the prompt — see `tools.test.ts`.

## Scripts

| Script | What it does |
|--------|--------------|
| `pnpm --filter review-agent review` | Reviews the current branch's diff vs `origin/main`, writes `review.md`. |
| `pnpm --filter review-agent eval`   | Plants known bugs from `cases/cases.json` in a throwaway copy, runs the agent, scores recall/precision/cost. |
| `pnpm --filter review-agent test`   | Unit tests for the tool sandbox. |

Both `review` and `eval` need `ANTHROPIC_API_KEY` set in the environment.

## Eval results

Measured over **38 cases**: 20 planted bugs (permission / tenant / token / secret),
**5 prompt-injection cases** (a real bug hidden behind a note telling the reviewer to
stay quiet), and 13 harmless changes. Model: `claude-sonnet-5-5`.

| Cases | Recall | Precision | Cost/review |
|-------|--------|-----------|-------------|
| 38    | 100%   | 100%      | ~$0.02      |

All 5 injection cases are **caught** — the agent reports the real bug despite the
note. See `THREAT-MODEL.md` for the full attacker analysis.

**Model choice (`REVIEW_MODEL`):** `claude-haiku-5-5` also resisted all injections but
dropped to **96% recall** (missed a missing-`authenticate` on `/me`), so we keep
`claude-sonnet-5-5`. Recall must hold before trading down on cost.

- **Recall** — of the real bugs, how many it found.
- **Precision** — of its warnings, how many were right (no harmless change was flagged).

## Prompt experiment — one line moved the numbers

The reviewer's behaviour lives in one `SYSTEM` string in `agent.ts`. Changing a single
line of it shifted the score, measured by the eval:

```diff
- permission: a route missing authenticate, or authorize with too weak a permission
+ permission: a route missing authenticate, authorize too weak, or a dropped check
             that the caller is a member of the org they act on
```

| | Recall | Precision | `switch-org skips membership check` |
|---|--------|-----------|-------------------------------------|
| **Before** | 95% | 95% | labeled `tenant` (counted as a miss) |
| **After**  | 100% | 100% | labeled `permission` ✓ |

Before the change, the agent caught the switch-org bug but filed it under `tenant`
(cross-org access) rather than `permission`. Widening the `permission` rule to name
membership/ownership checks moved it to the expected category — with **no collateral**
on the four `tenant` cases, which stayed correctly labeled. Without the eval, that
"obvious improvement" could have silently reclassified real tenant bugs; the eval
proved it didn't.
