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

Measured over **33 cases** (20 planted security bugs across permission / tenant /
token / secret, plus 13 harmless changes). Model: `claude-sonnet-5-5`. 3 runs, stable.

| Cases | Recall | Precision | Cost/review |
|-------|--------|-----------|-------------|
| 33    | 100%   | 100%      | ~$0.02      |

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
