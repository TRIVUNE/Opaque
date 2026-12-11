# Warp Factory: merged research

Facts only. Warp's documentation and pages are proprietary and are restated in own words; names of fields, events, menus and exact values are kept. Plural "the user's factory" means the live trial factory that was read.

## Sources

| Source | What it is | How far read |
| --- | --- | --- |
| Docs part 1 (lines 1-1128 of the downloaded docs text) | Overview, API and run endpoints, error codes, artifacts, events and filters, automations, blueprints, gates, transitions, stages, code-forge connection, workers, environments, benchmarks | 41 of 41 page sections, in full |
| Docs part 2 (1129-2441) plus the factory JSON schema | Factory definition as code, dashboard, Home, Factory MCP, skills, ten guides, harnesses; the schema file for `factory.yaml` (1140 lines) | All pages and the whole schema, in full |
| Docs part 3 (2442-3109) | How factories work, integrations (GitHub, GitLab, Azure DevOps, Jira, Linear, Slack, Teams), plans, MCP, measure-and-improve, Scorers, Self-improvement, permissions, preview URLs, runners, secrets, security, self-hosting overview | In full |
| Docs part 4 (3110-4536) | Self-hosting backends and worker reference, monitoring, teams, troubleshooting, six use-case recipes, Warp-hosted execution, webhooks | In full except the end of the zero-data-retention page |
| Live factory capture | The user's trial factory, read-only: definition files, Workers, Automations, Scorers, Self-improvement, Benchmarks, Metrics, Settings, Runs, one run, New run | Every page named, except the Blueprint page and the other five Scorers' Details and Config tabs |
| Manager's observation of the live Blueprint page | The running app, 2026-12-11 | The page as described in the brief |
| Earlier summary-based pass | Summaries of the public docs pages | Lowest trust; used only where the others are silent (noted inline) |

Trust order used: the schema file and live app data, then the documentation text, then the earlier summary pass.

## Concepts

| Term | Meaning |
| --- | --- |
| Factory | A hosted set of workers, automations, repositories, runners, skills, MCP servers and integrations that carries software work through stages. Its definition is a tree of YAML and Markdown files rooted at `factory.yaml`. |
| Work item | One request the factory acts on (an issue, a support thread, a pull request, a scheduled job, a Factory MCP task). It keeps its identity from intake to handoff. One work item can span several runs. |
| Foreman | The single worker that receives intake, coordinates the top-level workflow, relays questions and answers between workers and people, and returns results. Default target of automations. Its handle (the alias) is set at creation and cannot change. |
| Worker | A configured agent: description, harness, model, runner, host, MCP servers, secrets, shared prompt. A worker may run several stages. |
| Stage | A unit of work in the blueprint: a procedure (prompt), a worker, prose inputs and outputs, outgoing transitions and optional gates. |
| Transition | An edge from a stage to a sibling stage or to `end`. The condition is plain prose judged by the driving worker, not a rules engine. |
| Gate | A pause inside a stage that waits for a person's answer in the original foreman conversation. |
| Run | One cloud-agent execution. Child runs (workers dispatched by a parent) group under their parent. A run is not the work item. |
| Automation | A trigger plus filters that starts work, aimed at a worker or at a blueprint stage. |
| Scorer | An LLM judge that classifies completed runs against criteria and gives each class a score. |
| Self-improvement | A scheduled analysis of failing Scorer results that opens pull requests changing application code or the factory definition. Nothing is applied without review. |
| Benchmark | A suite of fixed tasks run under several configurations (model, harness, runner, definition branch) and scored. |
| Runner | A compute configuration: operating system, CPU architecture, size, image, setup commands. |
| Environment | Optional legacy grouping of Docker image, repositories, setup commands and secrets; factories manage their workspace by default. |
| Open Factory Spec | The MIT-licensed format that Warp's definition files implement. |

- The factory loop in the overview runs triage, spec, implement, review, verify, ship, monitor, with human checkpoints for spec, code and product. The default lifecycle names (Intake, Foreman, Triage, Planning, Building, Reviewing, Human handoff, Complete or Cancelled) are not required stage IDs.
- By default a factory pauses for a person at three points: spec approval, questions, merging. Workers never merge; repository permissions and branch protection govern merging.
- Sizing: keep repositories that ship together in one factory; keep separate products in separate factories. There is no "projects" layer.
- Inference is funded by Warp-hosted models, team-managed keys or endpoints, or team-owned harness secrets. Personal chat-product subscriptions and personal device keys are not used by factory runs.

## Factory definition

### Files

| Path | Content |
| --- | --- |
| `factory.yaml` | Required root document (exactly one). |
| `workers/<name>/worker.md` | One worker; front matter is configuration, body is the shared instructions. Directory name is the worker name and cannot change. May hold `skills/`. |
| `agents/<name>/agent.md` | Legacy form of the same. One root only: `workers/` or `agents/`, never both. |
| `automations/<name>/automation.md` | Front matter holds triggers and execution settings; the body is the starting prompt. |
| `stages/<name>.md` | Not in the docs. Seen in the live factory: one file per stage procedure. The schema lets a stage `prompt` be `{file: <path relative to the definition root>}`, which is how these are referenced. |
| `runners/<name>.yaml` | Compute definitions. |
| `routers/<name>.yaml` | Custom model routers; the file name is usable wherever a model is accepted. |
| `scorers/<name>/scorer.md` | One Scorer; body is the rubric. |
| `self-improvement/agent.md` and `self-improvement/skills/<skill>/SKILL.md` | Override for the Self-improvement worker (fixed file name even in a `workers/` tree). |
| `benchmarks/<suite-slug>/suite.yaml` and `.../tasks/<task-slug>.yaml` | Suites and tasks; the directory slug is the stable identity. |
| `skills/` | Shared skill folders (each with `SKILL.md`) and skill-reference YAML files. Worker-specific skills sit under the worker folder. |
| `webhooks/<name>.yaml` | Authenticated webhook endpoints. |

Hosting: Warp-managed (edited in the web app or a cloned Git repository; changes go to a branch and are merged to production from the dashboard) or a GitHub repository the team owns (Scale and Enterprise plans; GitLab and Azure DevOps hosting are also named). A definition can also be linked from an existing repository (needs `alias` in `factory.yaml`). Definitions hold configuration only; work items, runs and metrics live in the app. Warp applies a definition as one unit and keeps the last valid one when validation fails. Changes affect new runs only; existing work keeps the blueprint it started with. The pull-request check is named `warp/factory-config`. Public JSON Schemas exist for every document type; a validator script returns exit code 0 (pass), 1 (diagnostics), 2 (not validated).

### factory.yaml fields

| Field | Type and values | Meaning |
| --- | --- | --- |
| `schemaVersion` | constant `v1alpha1` (required) | Format version. |
| `name` | non-empty string (required) | Display name. |
| `description` | string | Optional text. |
| `alias` | up to 60 letters, digits, spaces, `.`, `_`, `-`; unique per workspace, case-insensitive | Foreman's @-mention handle and the suffix of the `factory:<alias>` label. Fixed after creation. |
| `repositories` | array (required, may be empty, unique items) | Each item: `name`, `owner`, optional `codeForge` (required on every item when more than one forge is set), optional `deferred` (boolean, default false: attach without preparing eagerly). |
| `codeForges` | unique list of `GITHUB`, `GITLAB`, `AZURE_DEVOPS` | Omitted keeps the stored set; empty means none and needs empty `repositories`. |
| `credentialStrategy` | `EXECUTOR` (default) or `CREATOR` (paid plan) | Whose credentials open pull requests: whoever runs it, or the user who created the run. Workers can override. |
| `github.mcpEnabled` | boolean, schema default false | Managed GitHub MCP for new Warp-hosted runs. |
| `github.factoryConfigChecks` | `main` (default) or `all` | Which pull-request base branches get the definition check. |
| `networkPolicy` | `allowedHosts`, `deniedHosts`, `extends` (`<policy>@<version selector>`) | Outbound rules; hostnames or literal IPs only, no URLs, ports, CIDRs or wildcards. A denial at either scope beats an allowance at either scope. No policy anywhere means unrestricted; `{}` blocks everything except always-allowed platform services. Built-in policies: `warp/claude-code`, `warp/codex`, `warp/package-registries`. |
| `experimental` | free map | Unknown keys kept. |
| `compactOnCacheTTLExpiry` | boolean, default false | Compacts long conversations when the prompt-cache time-to-live has lapsed (schema says staging only). |
| `restrictFollowupsToStarter` | boolean, default false | Only the starting user may send follow-ups; system state messages still continue runs; child runs follow the original starter. |
| `allowServiceAccountFollowups` | boolean, default false | Lets service-account keys through when the restriction is on. |
| `automations.githubOnboardingNotices` | boolean, default true | Hides future GitHub connection notices when false. |
| `secrets` | unique list of managed secret names | Granted to every agent. |
| `mcpServers` | map name to one transport: `warpId`, `command` (+ `args`, `env`), or `url` (+ `headers`) | Credentials never go in `env` or `headers`; use `{{SECRET_NAME}}`. |
| `hooks` | unique list of hook directories | Added after an agent's own hooks; Warp Agent harness only; not on every deployment. |
| `cloudProviders` | `gcp` (`projectNumber` as a quoted string, pool ID, provider ID, optional `serviceAccountEmail`) or `aws` (`roleArn`) | Identity federation for runs. `providers` is the read-only legacy alias. |
| `integrations` | unique list; each has `type` (`slack`, `microsoft-teams`, `linear`, `jira`; not `github`) | Omitted keeps current; empty detaches all. Slack: `bypassThreadReplyClassification`, `autoRespondToThreadReplies` (default true), `reactions` (slots `messageReceived`, `replyAcknowledged`, `succeeded`, `cancelled`, plus a `stages` map). Teams: the first two. Linear `teamIds` and Jira `projectKeys` are legacy and ignored. |
| `workerDefaults` | requires exactly one of `model` or `harness` | Keys: `prewarmedPool`, `model`, `harness`, `runner`, `environmentId`, `secrets`, `mcpServers`, `workerHost`, `computerUseModel`, `assignmentCommands`, `hooks`. A worker's own list replaces the default; an empty list clears it. `agentDefaults` is the deprecated alias; set only one. |
| `scorerDefaults` | `model`, `runner`, `secrets`, `mcpServers` | Judge defaults; Scorer models do not inherit from `workerDefaults.model`. |
| `selfImprovement` | `failedRunThreshold` (integer 1-50), `reviewerType` (`none`, `admins`, `team`, `custom`), `reviewerEmails` (required only for `custom`) | See Self-improvement. |
| `coordinatorAgent` | nullable directory name | Optional Project Coordinator; must be a declared local agent, not the main agent, not a blueprint target. |
| `blueprint` | object | See Blueprint. |
| `benchmarkRepoSubstitutions` | list of `source` and `target` (`codeForge`, `owner`, `name`; both GITHUB) | From the earlier summary pass only; not in the schema read. |

Legacy aliases: `agentDefaults` = `workerDefaults`; `agentType` = `workerRole`; `agent` = `worker` and `agents` = `workers` (automations, benchmarks, Scorers); `loopIn` = `gates`; `selfImprovement.model` is migration-only. Use one spelling per object.

### Worker front matter

| Field | Values and meaning |
| --- | --- |
| `description` | What the worker does. |
| `workerRole` | `CUSTOM` (default), `FOREMAN` (alias `MAIN`), `TRIAGE`, `SPEC`, `IMPLEMENT`, `REVIEW`, `VERIFY`. |
| `model` or `harness` | At most one; overrides the default. A model ID is shorthand for harness type `oz`. Team endpoints are `custom:<exact model name>`. |
| harness object | `type` (`oz`, `claude`, `codex`, `pi`; `claude-code` aliases `claude`), `model`, `reasoningLevel` (third-party only), `auth` (`source`: `managedSecret` with `secretName`, or `workerEnvironment`, needing a self-hosted host). `oz` rejects `auth` and `reasoningLevel`. Pi needs `provider/model`. `auth: null` clears inherited auth. |
| `runner` | Name of a file under `runners/`. |
| `environmentId` | Existing environment; omitted means Warp builds the workspace from the repositories. |
| `workerHost` | `warp` or a self-hosted worker ID; values beginning with lowercase `warp` are reserved; null or empty clears an inherited host. |
| `computerUseModel` | Warp Agent harness only; `computer-use-agent-auto` picks automatically. |
| `secrets`, `mcpServers`, `networkPolicy`, `credentialStrategy` | Per-worker overrides. |
| `spawnableBy` | Worker names allowed to start this worker as an ad hoc subagent; `[]` allows none; a worker may list itself. Without a blueprint only the foreman may start non-foreman workers. |
| `idleTimeoutMinutes` | 1-60; how long a finished session stays open for follow-ups. |

### Automation front matter

`enabled` (boolean, default true); `worker` (or legacy `agent`; default the foreman) or `stage` (enters a named stage through the foreman; needs a blueprint; cannot be combined with `worker`, `agent` or execution overrides); `triggers` (list of `provider`, `event`, optional `filter`, and for schedules `schedule`); execution overrides `displayName`, `model` or `harness`, `runner`, `environmentId`, `secrets`, `mcpServers`, `workerHost`, `computerUseModel`, `idleTimeoutMinutes`.

### Runner fields

`description`; `setupCommands` (run in order; nonzero exit or over 30 minutes fails setup); `failureSessionRetentionMinutes` (1-60); `capabilities` (Linux only: `harnesses`, `computerUse`); `instanceShape` (`vcpus` and `memoryGb`, both or neither; powers of two on Linux and Windows; macOS pairs 4/7, 6/14, 8/14, 12/28, 12/56); `platform.os` (`linux` default, `macos`, `windows`); `platform.arch` (`x86_64` default, `aarch64`; macOS is `aarch64`, Windows `x86_64`); `platform.linux.dockerImage` (required on Linux; glibc image with `bash`, `ls`, `mkdir`, and `git` for diff filters; default `warpdotdev/dev-base:latest`); `platform.linux.registryCredentialSecretName`; `platform.mac.version` (`"14"`, `"15"`, `"26"` default, `"27"`). Windows is a Server 2022 VM with no image setting. A setup file can append `KEY=VALUE` lines to `$WARP_VARS_FILE`; names starting `WARP_` or `OZ_` are reserved.

### Other files

| File | Fields |
| --- | --- |
| Router | `name`, `type` (`complexity` with `easy`/`medium`/`hard`, or `prompt` with ordered `description` and `model` entries), `default` (concrete model), `routing`. |
| Webhook | `enabled` (default true), `authMode` (`token` default, `url_token`, `signature`), `signatureScheme` (only with `signature`: `github`, `pagerduty`, `sentry`, `standard_webhooks`, `stripe`, `vercel`), `secretName` (required; a name, not a value), `deliveryIdHeader` (up to 64 characters, no credential headers). `authMode` and `signatureScheme` cannot change after creation. |
| Skill reference | `source` (`[host:]owner/repo[@ref]` or a mapping), `include` (non-empty names, paths or globs), optional `exclude`. A ref is a branch, tag or full 40-character SHA; no ref uses the default branch's latest commit. |
| Self-improvement agent | Front matter required (`{}` inherits all); body up to 16,384 bytes; `model` (ID, `router:<slug>`, `custom:<slug>`), `runner`, `secrets`, `mcpServers`, `spawnableBy` (default foreman only). No `workerRole` or `harness`. |

## Blueprint

### Model

- `blueprint.worker` is the foreman and runs the root scope. `blueprint.start.to` lists entry edges for stages of the root scope (never `end`). `blueprint.stages` maps stage names to stages.
- Stage names are unique across the whole blueprint including nested scopes, contain no `/`, and cannot be `start`, `end` or `foreman`. `end` must be reachable from `start`; disconnected stages can still be entered by stage-targeted automations.
- A stage has exactly one shape: a leaf (`prompt` and `worker`), a nested scope (`start` plus `stages`, no `prompt`), or an import (`extends`).
- `extends` imports another blueprint; with it, `worker`, `start` and `stages` are not allowed, and only the overlays `params`, `staffing`, `workers`, `gateOverrides` are. Without it those four are not allowed.

| Stage key | Meaning |
| --- | --- |
| `worker` | Directory name of the worker. If it equals the enclosing scope's worker the stage runs inline in that conversation; otherwise the scope's worker dispatches it as a child run. Containment must be acyclic. |
| `prompt` | Inline text or `{file: path}`; not allowed with `stages`. |
| `inputs`, `outputs` | Prose contracts, not typed schemas. The driving worker binds inputs from context and reads outputs to choose edges. Name the command, exit code and commit rather than "checks passed". |
| `description`, `displayName` | Shown in the Blueprint details panel; null clears. Identity stays with the map key. |
| `params` | Parameter text map. |
| `gates` | Map of gate name to gate (at least one); valid on leaf and scope stages. |
| `to` | One sibling stage or `end` as a string, or an ordered list of `{stage, when}` (both required). |
| `start`, `stages` | Entry edges and child stages of a nested scope. |
| `loopIn` | Deprecated alias of `gates`. |

### Transitions

- A single unconditional string, or an ordered list; every list item needs `when`. The first match wins, so specific conditions go first; declaration order of stages does not matter.
- Conditions are prose about the request, a stage's reported results or a gate's answer. If none match, the coordinator asks for the missing decision instead of finishing.
- `end` finishes the configured workflow only; it does not mean the bug was fixed or merged. Reaching the `end` of a nested scope returns its outputs to the enclosing scope and does not finish the work item.
- Typical patterns: plan-or-implement entry; implement to review, with review returning findings to implement on the same branch and pull request or accepted work to `end`; triage-only, investigate-only, review-only and verify-only paths that finish at a foreman publication stage with `to: end`. A stage-targeted automation skips the entry transitions.
- Follow-ups resume the stage they concern; they do not re-run entry rules.

### Gates

| Key | Meaning |
| --- | --- |
| gate name | Stable key (for example `plan-review`) that edges can read. |
| `prompt` | What the person decides and what to prepare. |
| `outputs` | The allowed answers. |
| `when` | Optional prose condition. Without it the gate opens when the stage's work is done; with it the worker checks it during the work and again before finishing. |

All open gates must be answered before the stage finishes; several open gates are asked together. An unrelated reply leaves the gate open. "Changes requested" satisfies the gate and selects the revision edge; a revised plan needs a new answer. Gates do not enforce repository permissions. `gateOverrides` can patch or remove a gate (`null`) in an imported blueprint; a patch adds a gate only when `prompt` and `outputs` are present.

### The live factory's blueprint

Start edges: stage `research` for a bounded informational question, otherwise stage `work`. `work` is a nested stage holding four stages: triage, spec, implement, review. The blueprint page counts 10 stages, 22 transitions, 3 workers; inside `work` there are 6 stages and 16 transitions (the scope's start and end boxes are counted). A spec gate ("scoping") belongs to a stage. Spec stage: interview in batched rounds, write a spec on a branch in a draft pull request, wait for approval of the current revision. Review stage: re-read the diff, judge it, give each finding a class (unambiguous or ambiguous) and a verdict (`accepted`, `revision_needed`, `human_decision_needed`); never merges.

### How it is drawn and navigated (live app)

| Item | Observation |
| --- | --- |
| Page layout | Left app sidebar; canvas on a light grey background in the middle; right panel with tabs Overview and Runs; zoom out, zoom in and fit buttons at the bottom right; a map icon at the top left of the canvas; a pointer/code toggle at the top of the canvas; Edit and Setup buttons at the top right; a toast at the bottom (for example "1 requires human review"). |
| Stage box | White rounded rectangle; small icon and bold stage name at the top left; "N runs" in grey at the top right; "Orchestrated by <worker>" in small grey text below. Start and End are boxes too. |
| Nested stage | A larger group box titled "<name> · N nested stages", inner stages drawn inside it, "Orchestrated by <worker>" at its bottom. |
| Transitions | Thin grey curved lines with arrowheads, routed around boxes in side lanes; several can run in parallel. Hovering a line shows nothing. |
| Overview panel | Whole stage list as a tree (nested stages indented, coloured icon per stage); counts (Stages, Transitions, Workers); every transition listed as "A → B". |
| Entering a nested stage | The nested stage's row has an "Open nested scope" arrow. It replaces the canvas with only that scope's inner stages, laid out again at full size; URL gains `?scope=<stage>`; breadcrumb becomes `<factory> > Blueprint > <stage>`; a "Back to parent stage" button appears at the top of the canvas; the panel shows a removable chip "<stage> ×" and lists only that scope's stages and transitions. |
| Selecting a stage | Click outlines it in blue. The panel shows icon, name, description and tabs Overview / Config / Runs. Overview lists its worker, nested stages, transitions and gates (a gate has a hand icon). Config lists entry conditions (each with its source stage), exit conditions and the stage prompt. |
| Selecting a transition | Done from the panel. The line turns blue, its two end stages stay sharp and every other stage fades. The panel shows "Transition start / end", "Transition rule" (the when, in plain English) and "Transition priority" (the source stage's outgoing transitions in order, first match wins, the selected one marked "Viewing"). |
| Navigation outline | The map icon opens a "Navigation" panel over the canvas: Factory, then every stage as a tree; choosing one jumps to it. |
| Code view | The code toggle replaces the canvas with the whole `factory.yaml` in a read-only editor (label "Read-only"); URL gains `view=definition`. |
| Canvas controls | Scroll, drag or arrow keys pan; pinch, Ctrl/Cmd/Shift + scroll, or double-click zooms; Tab focuses stages and transitions. |

Editing: a Warp-managed blueprint can be edited in the diagram; a GitHub-backed one is read-only and changes by pull request. Test a blueprint by starting new work in a disposable repository; a completed run alone does not prove the intended edge was taken.

## Runs

| Topic | Facts |
| --- | --- |
| API states | `QUEUED`, `INPROGRESS`, `SUCCEEDED`, `FAILED`; platform errors give `ERROR`. `status_message` carries detail. |
| Live Runs filters | Chips: My runs (on), the factory (on), Running, Complete, Failed, Blocked, Cancelled, Archived, Background runs, Tests. Chips write `status=`, `source=`, `tests=true` into the URL. A run row shows a status square with a count badge, title, a "Review requested" link chip, a source chip (for example "Warp Web"), creator avatar and age. Empty state "No runs found". |
| Home filters | Waiting on you (default), Active, Complete, Blocked, Failed; search "Search your runs…"; groups Today, This week, All time. |
| Waiting on you | Asked question, answered question (information only), spec review, PR review, blocked, failed. A pending item shows here instead of its other status. A PR review clears when a review is submitted or the PR closes; a question clears when answered; any item can be marked resolved (with Undo); opening marks read only. Spec reviews offer "Request changes" and "Approve & merge". |
| Run page | Header breadcrumb `<factory> > Runs > <title>`, rename pencil, icons for timeline toggle, transcript toggle and a kebab menu. Transcript in the middle; a "Follow up" box at the bottom. Right panel tabs Artifacts and Metadata. |
| Timeline | Across the top: one lane per actor (a "Stages" lane, the user, the foreman, each stage or worker that ran), bars for activity with a hover card (for example "Sandbox idle 1:26 PM → 1:29 PM · 2min 41s"), a time axis with a playhead, a range slider beneath; markers such as a diamond on the foreman bar and a check mark on a finished stage. |
| Metadata tab | Environment (name, ID, image), runner (name, OS, architecture), run ID, run time, created, source, harness, model, usage (expandable). |
| Actions | Open the full session, stop (immediate, no confirmation), score the run, add it to a benchmark. Child runs listed under the parent. |
| Follow-ups | A finished run does not resume once its sandbox has shut down; a follow-up then starts new work (a "Fork to local" option exists for standalone runs). While the sandbox is alive a follow-up continues the run. Idle window after completion: `idleTimeoutMinutes` (default 10, 60 for orchestrated child runs); a self-hosted worker defaults to 45 minutes; 0 exits at once. Replies in a Slack thread or a Linear or Jira agent session continue the same run. |
| Artifact types | `PLAN` (inline content), `PULL_REQUEST`, `SCREENSHOT`, `FILE` (recordings are `FILE` with a video type), `EXTERNAL_REFERENCE`. A file left in the sandbox is not an artifact until uploaded. Files return a temporary signed download; store the artifact UID. Sharing: plan link, private media link, public embed, uploaded file, external link. Pull-request evidence attaches as Link only (default) or Embed (public to anyone with the URL). |
| Preview URLs | A running sandbox server exposed in a browser (team setting). Scopes `PRIVATE` (default for person-made runs) and `TEAM`; service-account runs need `TEAM`. Lifetime is capped by the sandbox; deleting a preview does not stop the server. |
| Endpoints | Create, get, follow-up and cancel runs; factory runs are dispatched with a factory endpoint. Cancelling a pending run conflicts until a worker claims it; self-hosted, local and GitHub Actions runs cannot be cancelled through the API. |
| Run metadata | Up to 20 string keys per run (key 1-64 bytes, value up to 256 bytes), exposed to setup as `WARP_METADATA_*`; no credentials. |

Run time is not billable agent time. Platform errors are retried automatically for `internal_error` and `resource_unavailable` only.

## Workers

- Default workers in a new factory: Foreman, Lifecycle worker (triage, planning, implementation and review in one conversation), Researcher (bounded question, no code change). Default skills: GitHub on all, Slack on the foreman, Linear or Jira when chosen.
- The live factory has three: a foreman (only communicator with the user; routes; relays user words verbatim; raises inbox attention of type `spec_review`, `pr_review` or `question`; completes the root task only for finished change work or answer-only work), a read-only researcher (answers with citations, no delegation or computer use), and a task worker (owns one task through the lifecycle; checks for existing work first; labels every pull request it opens or adopts; never merges; speaks to the user only through the foreman).
- Workers page: breadcrumb `<factory> > Workers`; header buttons New, a filter icon, Setup; one card per worker with icon, name and a two-line description.
- Worker page: name with the note that names cannot change; tabs Prompt, Automations, Settings; Save (grey until a change) and a kebab menu at the top right.

| Tab | Content |
| --- | --- |
| Prompt | "Worker prompt": the base prompt (same text as `worker.md`). |
| Automations | Automations that use this worker, or the empty state "No automations yet" with a View automations button. |
| Settings | Description (single line); Worker resources with a "View defaults" link; MCPs (Add MCP); Secrets (Add secret); Harness; Model (with a link to team model settings); Host (Warp hosted or a self-hosted worker); Runner. A Claude Code or Codex harness adds an Auth field with a button to create a team-owned secret. |

- Harness choices: Warp Agent, Claude Code, Codex, Pi. Third-party harnesses need a Scale or Enterprise plan and a team-owned key; Claude Code runs cannot use background commands; a team admin can disable any harness. Claude Code and Codex use the Agent Client Protocol with a sidecar, falling back to a terminal.
- A custom worker adds no stage by itself; it must be assigned to a stage or dispatched. The foreman dispatches with the `run_agents` tool and can override environment, runner, host, harness and model for one dispatch.
- Skills: a folder with `SKILL.md`; instructions only, no tools, access or credentials. Warp-provided skills: `oz-platform`, `factory-files`, `factory-mcp`. Live factory skills: code-quality, code-review, github (with a thread-resolving script), pre-work-checks, ui-verification.
- A stopping instruction in a prompt is not access control; enforce read-only access in credentials.

## Automations and triggers

- Matching: all filter keys must match (AND); within one key any listed value matches. `in` (a plain list) and `not_in`; a value in both is rejected; unknown events, keys or operators are rejected; empty lists and `null` add no restriction. Filters decide whether work starts; they do not control access. One event can match several automations and start one run each. Unmatched events are not replayed.
- Webhook `payload` filter: JSON pattern with `in`, `not_in`, `exists`, `contains` (case-sensitive); limits 10 nesting levels, 64 leaf fields, 32 values per set; an unevaluable filter never matches.

| Provider | Events |
| --- | --- |
| `github` | Issue, pull request, review, push, check suite, workflow run and commit status events (25 in the summary pass); examples `issue_created`, `issue_labeled`, `issue_assigned`, `pull_request_ready`, `pull_request_synchronized`, `pull_request_labeled`, `pull_request_merged`, `pull_request_review_submitted`. Filters include `repos`, `labels`, `assignees`, `authors`, `branches`, `base_branches`, `paths`, `reviewers`, `review_states`, `workflows`, `conclusions`, `contexts`, `mentioned`, `skip_bots` (`all` default, `self`, `none`). |
| `gitlab` | `bot_mentioned`, `merge_request` (with `actions`), `push`. |
| `azure_devops` | Pull request and work item events; `push` is accepted in files but not offered in the editor. |
| `jira` | `issue_created`, `issue_labeled`, `status_changed`, `agent_session_created`, `app_mentioned`. Filters `project_keys`, `labels` (case-sensitive), `keywords`, `jql` (replaces project and label filters). |
| `linear` | `issue_labeled`, `comment_created`, `agent_session_created`, `issue_created`, `issue_assigned`, `issue_state_changed`. Subscribing to one does not subscribe to another. |
| `slack` | `app_mention`, `message_dm`, `message_posted`, `reaction_added`, `member_joined_channel`. |
| `teams` | `app_mention`, `message_posted` (provider is `teams`; the integration type is `microsoft-teams`). |
| `factory` | `work_item_stage_changed` with `stages` among `TRIAGE`, `SPEC`, `IMPLEMENT`, `REVIEW`, `COMPLETE`, `CANCELLED`. |
| `schedule` | `cron_fired` with `schedule.cron`: five-field UTC cron or a descriptor such as `@daily`, `@every 1h`; optional `schedule.name`; no time-zone prefix, no daylight adjustment. |
| `webhook` | `received`, with exactly one `webhook_ids` entry and optional `payload`. |

- Defaults created on connect: GitHub (mentions and assignments; PR closed or merged completes linked work; issue labeled and PR labeled start work; review submitted on labeled PRs), GitLab bot mention, Azure DevOps mention or assignment, Jira, Linear, Slack, Teams.
- The live factory has five GitHub automations: issue labeled (issue created or labeled with the factory label; no stage), mentions and assignments (issue or PR mentioned or assigned; two mention handles), PR closed or merged (completes the task only after all deliverables land; an unmerged close does nothing), PR labeled (targets the review stage), PR review submitted (targets the implement stage; revises the existing PR, never opens a second).
- Automations page: breadcrumb `<factory> > Automations`; header buttons Manage Webhooks, New, Setup; table columns Automation, Trigger, Last run, Enabled (toggle). Below it a "Suggested" section with tabs Suggested, Incidents and triage, Implementation, Code review, Security and monitoring, and cards with an Add button (for example stale-review follow-up, flaky-test fix, dependency audit, vulnerability search, reviewer assignment, CI fix). A trigger editor has a Triggers section with "More filters" and a "Test filter" button for webhooks. Automations from an externally hosted definition are read-only.
- Webhooks (a tab in Automations): create, copy the ingress URL, rotate a secret (the old one stops at once), delivery log (at least the latest 50 deliveries and 7 days; labels Accepted, Duplicate, Rejected (auth), Rejected (invalid JSON), Rejected (too large)). Responses: 202 accepted, 401, 400, 404, 413 (over 256 KB), 429 (over 60 per minute). Up to 20 webhooks per factory. Duplicate detection uses the configured delivery header, then the provider's header, then `X-Warp-Delivery-Id`, then a body hash.

## Scorers

- An LLM judge. Each result stores a classification, its score and reasoning. A run passes when the score meets the pass threshold. Scoring again replaces that Scorer's earlier result for the run. A single run can be scored on demand to test the rubric.
- One target per Scorer: selected workers, blueprint `stages`, or the whole task tree (`scope_mode: task`, excluding judge and Self-improvement runs).
- File fields: `name`, `description`, target, `output` (only `classification`), `passingScore` (0-1, required), `samplingRate` (0-100, default 10, 0 stops automatic scoring), `model` (required unless `scorerDefaults.model`), `selfImprovement` (default false), `labels` (1-20; each a unique `value`, a `score` 0-1, optional `description`; at least one label at or above and one below the threshold), `runner`, `secrets`, `mcpServers`.
- Live Scorers page: breadcrumb `<factory> > Scorers`; header search icon, New, chat icon; rows with title, a sub-line "N outcome classifications" and the scope, and a red trash icon. Six exist: Verbosity (proportionate, verbose, terse), Task Compliance, Stage Transition Compliance (checks that each stage move was recorded with the transition tool and gates were not skipped), Procedure Compliance, Efficiency, Code Quality (approve or block on a diff).
- Scorer page: tabs Details and Config; header kebab, Save, "Score past runs". Details: all-time Scorer cost, a 30-day trend with Pass rate and Daily cost toggle, worker filter chips, an empty state "No scores in this range". Config: Scope (workers, Add worker), Judge instructions (scrollable editor), Judge model, Judge resources (Runner, Secrets, MCPs, each "From Worker defaults" with Customize), Classifications (label, score, description; passing ones marked; Add classification), Pass threshold, Sample rate (0% pauses), Self-improvement toggle.

## Self-improvement

- Enabled per Scorer. A failure is a score below that Scorer's threshold.
- Schedule: an agent with 25 distinct unreviewed failures, or whose oldest unreviewed failure is 7 days old, gets one follow-up run; `failedRunThreshold` (1-50) overrides the count. Needs a GitHub-backed (or GitLab or Azure DevOps-backed) factory for the scheduled mode in the docs. "Run now" starts a check early and can include an agent with one failure; the user cannot pick agents or failures.
- Output: pull requests against application code or, for file-defined factories, against the definition (prompts, skills, configuration). Each pull request has a "Regressions addressed" section linking failing runs and Scorer results. Nothing merges unreviewed.
- Reviewer: `admins` (team admins and owners), `team`, `custom` (`reviewerEmails`), `none`; one eligible person is chosen at random.
- Page: breadcrumb with a help icon; buttons Configure and Run now; empty state "No self improvement PRs yet" (text: proposed changes appear for approval; not every run creates a PR) with a View all runs button. The analysis model is set in Factory settings.

## Benchmarks

- A suite is a reusable set of tasks with one target: a worker, a blueprint stage (a trial stops when that stage completes), or a whole task (`scope_mode: task`). A trial is one task under one configuration; repetitions add trials. A blocked trial stays Blocked but can still be scored.
- Suite file: `name` (unique in the factory), `description`, one target, `correctnessScorer` (`model`, `runner`), `configurations` (1-6 presets with unique names; each lists per-worker `model` or `harness`), `tasks` (ordered slugs). Task file: `title` (unique), `prompt`, `successCriteria`, optional `sourceRunId`, `tags`, `startingRepoRefs` (pinned to 40-character commit SHAs, not branches or tags).
- Create (web): Benchmarks, New, name and optional description, choose a worker or Stage, Add task ("Start from scratch instead" or pick completed runs), title, prompt, "Correctness criteria", optional pinned repositories, Save. A completed run's menu has "Add to benchmark"; the foreman writes the task into the definition for review.
- Run: "Setups" (blank "Factory branch" means production, or name a definition branch; "Add setup" for more), Scorers (Correctness is always included), "Repetitions", "Harness credentials" for manual Warp-hosted setups, "Run benchmark"; cancel while running or scoring.
- Results: overall recommendation (needs two comparable configurations), additional recommendations (most efficient, lowest cost), a chart of correctness against average cost, an overall table (each Scorer's average and a combined Overall), expandable rows by configuration, task and repetition, Scorer grids per task, a Runs tab. Averages use the final attempt of trials that executed successfully; totals include retries and failures; elapsed time includes scoring. A scoring error is not a failing verdict; "Rescore missing scores" (three-dot menu next to Run, then "Confirm rescore") reruns scoring only. Past results do not change when a suite is edited.
- Live page: breadcrumb `<factory> > Benchmarks`; header search, filter, New; empty state "You haven't created any benchmarks yet." with a New benchmark button.
- Apply a result by changing one configuration at a time and comparing later runs against the recorded baseline.

## Metrics

- Two places: the team Metrics page (all factories, filter by factory) and a factory's Metrics page (locked to it, adds the Scorers tab). Date range Last 7 days (default), Last 30 days, Last 90 days, Custom… (UTC days, kept in the URL as `from` and `to`); charts bucket daily under 90 days, weekly from 90; deltas compare with the previous window of equal length. Filters User and Automation apply to Spend, Efficiency, Productivity, Scorers. Pull-request metrics need a connected code host and cover activity after connection.

| Tab | Content |
| --- | --- |
| Spend | Total, inference, compute and platform spend (with agent hours); spend over time by factory; cost components; agent hours; spend by model, by harness (Warp, Claude Code, Codex, Pi); background spend (scoring, Self-improvement, benchmarks). |
| Efficiency | Cost per merged PR; PRs merged per $1K; agent hours per merged PR; trend; breakdowns by automation, requesting user (including `Automations` and `Unattributed`) and factory; "Most expensive PRs" table (PR, factory, owner, cost, cost driver, status); cost drivers by model and component. |
| Productivity | PRs opened, shipped (merged), abandoned (closed unmerged, or 7 days without a commit or human activity); median first review wait (excludes bots and agents); daily throughput; Cycle time (DORA) with kickoff to PR open, PR open to first human review, first review to merge; revert rate. |
| Scorers | Overall pass rate (weighted), runs evaluated (by run last-update time), lowest Scorer, improving Scorers ("N of M"), pass-rate trend by Scorer, a card per Scorer. |
| Autonomy | Human touchpoints per merged PR (headline and trend), including human follow-ups on linked tasks. |
| Adoption | Share of merged PRs attributed to factories; factory and non-factory PRs; active factories; adoption trend; top non-factory contributors by repository and by user. |
| Setup | Live app only: onboarding checklist (connect integrations, create an automation, check the learning run, how to use the factory in your apps) and a schedule-a-demo button. |

Spend and cost-per-PR figures are comparison values, not invoice totals. The documented improvement loop: create a Scorer, record a baseline, investigate failures and fix misleading criteria, change one thing and benchmark, apply only on evidence, keep monitoring.

## Settings, integrations, runners and permissions

- Factory settings (live) left list: General info, Worker defaults, Scorer defaults, Benchmarking, Factory integrations, Factory repo, Runners, Access, Danger zone. General info: name, creator and date, UID (copy icon), read-only foreman name, optional avatar, "Pull request author" (Worker or Run creator), "Who can send follow-ups" (anyone with access to the run, or only the starter). Worker defaults: harness, default model, host, runner, secrets, MCPs. Scorer defaults: runner, secrets, MCPs inherited with Customize. Benchmarking: default judge ("Default (platform judge)"). Factory integrations: Git providers (GitHub connected) and cloud providers (AWS, Google Cloud). Factory repo: "Warp managed repo" with a Migrate button to move the definition to GitHub. Runners: New runner and a list. Access: roles (paid plan). Danger zone: delete factory. The documentation lists the same areas as Identity, Repositories, Pull request authorship, Analysis model, Runners, Integrations, Deletion; settings of an externally hosted factory are read-only.
- Integrations (one line each): GitHub (app installed per repository; label `factory:<alias>` routes work; permission set includes contents, issues, pull requests and workflows write); GitLab.com Premium or Ultimate (group-level link, manager account plus one bot per factory); Azure DevOps Services only (per-factory Entra identity); Jira Cloud only; Linear (workspace app plus per-user account link); Slack (one Slack app per factory; the app must be in each channel); Microsoft Teams (standard and shared channels; admin uploads the app); custom webhooks; Factory MCP (hosted MCP server for coding agents with tools such as `send_task`, `get_task`, `create_factory`; no per-factory or read-only scopes); factory endpoints (`POST /factory/{uid}/runs`). A requester must link their own account for Slack, Jira, Linear and Teams. Integration tools are supplied to agents separately from configured MCP servers.
- Roles: Factory user (view and run), Editor (configure workers, automations, repositories, definition; attach secrets and integrations; create factories), Admin (manage roles; delete). Team and workspace admins inherit Admin. Roles do not grant repository or service access and do not decide approvals or merges. On Start and Scale non-admin members are Editors. Path: factory Settings, Access, "Manage team access", Role dropdown (Factory User or Factory Editor).
- Secrets live on a team Secrets page, not per factory; types Raw value (injected as an environment variable of that name), Private image credential (pulls the sandbox image only), AWS ECR credential. Creating a secret grants nothing; attach it to workers or list it in files. Each injected `NAME=value` must fit in 128 KiB. Rotation keeps the name; deleting is permanent.
- MCP: transports `warpId` (or `warp_id` in the CLI and API), `command`, `url`; names unique; `{{NAME}}` placeholders resolve secrets; OAuth-gated servers need a managed installation authorized in a browser first.
- Plans: Start, Scale, Enterprise (separate from Warp Agent subscriptions). Scale adds shared usage, third-party harnesses, team-managed inference and a definition in your own repository; Enterprise adds managed self-hosting. Factory runs draw on shared team usage, never a personal allowance.
- Execution: Warp-hosted sandboxes by default (Linux container, macOS VM, Windows VM) or a managed self-hosted worker (Docker, Kubernetes, Direct, Command backends) connecting outbound only. Control plane stays with Warp; checkouts and commands stay local when self-hosted. Self-hosting details, API error codes and billing are out of scope here: the API reports errors as JSON with `type`, `title`, `status`, `detail`, `error`, `retryable`, `trace_id`.

## The UI of each page

| Page | Facts |
| --- | --- |
| Left sidebar (factory mode, live) | Factory switcher, then New run, Metrics, Runs, Blueprint, Workers, Automations, Scorers, Self-improvement, Benchmarks, Factory definition, Factory settings; Recents at the bottom. Without a factory selected ("home mode"): Inbox, New run, Metrics, Runs. Docs add team-wide items Metrics, Runs, MCPs and apps, Secrets, Integrations and a "+" next to Factories that opens the setup wizard. |
| New run | Breadcrumb `Runs > New run`; centred logo; prompt box "Tell me what you'd like to build in <factory>..." with a plus button; a factory selector; send arrow (disabled when empty); footer link on messaging the foreman from connected apps. |
| Home | Personal: runs the user started and items waiting on them across factories; opens items in a side pane with a link to the PR, spec, thread or ticket, "View run details" and "Mark as resolved". Also a tab in the Slack app, grouped by stage. |
| Blueprint | See Blueprint. |
| Runs, Run page | See Runs. |
| Workers, Worker page | See Workers. |
| Automations | See Automations and triggers. |
| Scorers, Self-improvement, Benchmarks, Metrics | See their sections. |
| Factory definition | A file tree (folders truncated in the sidebar; the full path shows in the URL as `path=`), a file viewer with Preview and Source modes; for a Warp-managed definition a Save button, a three-dot menu with "Clone repository" and "Create PR", and a branch selector with search; a GitHub-hosted definition is read-only with a link to the repository. |
| Factory settings | See above. |

## Conflicts settled

1. Blueprint drawing. Docs parts 1 and 4 say the docs do not describe how a blueprint is drawn; part 2 says a workflow diagram on the Blueprint page. Winner: the manager's observation of the running app, which gives the full description (boxes, curved lanes, nested scopes, panel).
2. Default of `credentialStrategy`. The schema gives none; docs say `EXECUTOR`. Winner: the live `factory.yaml`, which shows `EXECUTOR`.
3. Default of `reviewerType`. The schema leaves it to the server; the docs say `admins`. Winner: docs, as the schema is silent rather than different.
4. `github.mcpEnabled`. The schema default is false when the key is omitted; the docs say new factories are created with it on. Winner: both hold; the live definition has it true, so the false default applies only to an omitted key on an older factory.
5. `schemaVersion`. The earlier summary pass says `v1alpha2` is also accepted; the schema file says the constant is `v1alpha1` and the live file uses it. Winner: the schema file.
6. Idle time after completion. Worker front matter says 10 minutes (60 for child runs); the self-hosted worker reference says 45. Settled as different layers: the definition value applies to Warp-hosted runs, the worker setting to self-hosted workers; a task-level value beats both.
7. Run state names. The API has `QUEUED`, `INPROGRESS`, `SUCCEEDED`, `FAILED` (plus `ERROR`); the live Runs filter shows Running, Complete, Failed, Blocked, Cancelled, Archived; Home shows Active, Complete, Blocked, Failed. Winner: all kept, each labelled by where it appears; they are different layers, not one list.
8. Factory sidebar contents. Docs part 2 lists factory items without Runs or New run; the live sidebar has both. Winner: the live app.
9. Name of the personal landing page. Docs call it Home; the live app's no-factory sidebar shows "Inbox". Winner: the live label for the sidebar entry; "Home" kept for the docs' description of its content because nothing shows the content under the new label.
10. Metrics tabs. Docs list six tabs; the live page has a seventh, Setup. Winner: the live app.
11. Role names. The docs use "Admin, Editor, User" in prose and "Factory User", "Factory Editor" in the dropdown path. Winner: the dropdown path text, since it quotes the control labels.
12. Definition folders. Docs list no `stages/` folder; the live factory has one. Winner: live data, reconciled with the schema's `prompt: {file: ...}` form (a naming convention, not a reserved folder).
13. Trigger provider for Teams. Provider is `teams` in triggers, `microsoft-teams` as an integration type. Winner: the schema and trigger pages; both are right in their place.
14. `automation.enabled` default. One recipe sets it false for testing without stating the default; the definition page says true. Winner: the definition page.
15. Terms worker and agent, route and transition. Settled as aliases (worker/agent, transition/route/edge, loopIn/gates).

## Open questions

1. The live worker settings show a model different from the `workerDefaults.model` in `factory.yaml` (and the run's metadata shows the worker's model). Is the worker setting an override stored elsewhere, or does the page show a resolved value?
2. The rest of the live "mentions and assignments" automation file after the pull-request-assigned event did not render, so its remaining events and filters are unknown.
3. The Details and Config tabs of five of the six live Scorers were not opened; only Verbosity is described.
4. The live Runs list columns and sorting are unknown; only one run row existed.
5. Whether the live Blueprint Edit button opens an on-canvas editor, and what Setup contains, was not observed.
6. The run page's transcript toggle showed the same text as the report; a separate transcript view was not found.
7. Whether `compactOnCacheTTLExpiry`, hooks and ad hoc subagents reach production deployments is not stated.
8. The earlier summary pass lists `benchmarkRepoSubstitutions`, absent from the schema read; its status is unconfirmed.
9. Whether "Inbox" (live) and "Home" (docs) are the same page is not confirmed.
10. How the Spend chart values and the factory-loop diagram image look is not recorded; only labels were read.
11. The schema forbids `blueprint.staffing` without `extends`; the docs say nothing on this, so it is unconfirmed by the product's own run.
12. Which team default applies for the Pi harness when several provider secrets exist is not stated.
