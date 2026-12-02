import type { IntentDestination, IntentDomain, InterpretedIntent } from "@gitintent/shared-contracts";

export type IntentProviderKind = "openrouter" | "ollama";

export interface IntentProviderConfig {
  provider?: IntentProviderKind;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

const DESTINATIONS: Record<IntentDestination, { domain: IntentDomain; label: string; terms: string[] }> = {
  overview: { domain: "local-git", label: "Repository overview", terms: ["overview", "repository status", "repo status", "working tree", "health", "summary"] },
  changes: { domain: "local-git", label: "Changes and diffs", terms: ["changes", "diff", "modified files", "staged", "unstaged", "untracked", "conflict", "conflicts", "merge conflicts"] },
  branches: { domain: "local-git", label: "Branches", terms: ["branch", "branches", "remote branches", "remote branch", "checkout", "switch branch", "create branch", "delete branch"] },
  history: { domain: "local-git", label: "Commit history", terms: ["history", "commit", "commits", "log", "blame", "reflog", "show commit", "commit graph"] },
  stashes: { domain: "local-git", label: "Stashes", terms: ["stash", "stashes", "shelve", "save changes temporarily"] },
  remotes: { domain: "local-git", label: "Remotes and synchronization", terms: ["remote", "remotes", "origin", "fetch", "pull", "push", "sync", "synchronize", "upstream"] },
  tags: { domain: "local-git", label: "Tags and versions", terms: ["tag", "tags", "annotated tag", "release tag", "version tag"] },
  operations: { domain: "local-git", label: "Git operations", terms: ["stage", "unstage", "commit changes", "commit these", "git operation", "merge", "merge branch", "rebase", "rebase branch", "reset", "revert", "undo", "undo last commit", "cherry-pick", "squash", "bisect", "submodule", "submodules", "worktree", "worktrees", "hooks", "git config", "sparse checkout", "git lfs"] },
  "pull-requests": { domain: "github", label: "Pull requests", terms: ["pull request", "pull requests", "pr", "prs", "review request", "code review", "merge request"] },
  issues: { domain: "github", label: "Issues", terms: ["issue", "issues", "bug report", "ticket", "assign issue", "label issue"] },
  releases: { domain: "github", label: "GitHub releases", terms: ["github release", "releases", "publish release", "release notes"] },
  actions: { domain: "github", label: "GitHub Actions", terms: ["github actions", "workflow", "workflows", "ci", "cd", "pipeline", "check run", "checks"] }
};

function result(input: {
  kind: InterpretedIntent["kind"];
  domain: IntentDomain;
  destination?: IntentDestination | null;
  capability: string;
  request: string;
  confidence: number;
  clarification?: string | null;
  explanation: string;
  provider: InterpretedIntent["provider"];
}): InterpretedIntent {
  return {
    kind: input.kind,
    domain: input.domain,
    destination: input.destination ?? null,
    capability: input.capability,
    normalizedRequest: input.request.trim(),
    confidence: input.confidence,
    requiresClarification: Boolean(input.clarification),
    clarificationQuestion: input.clarification ?? null,
    explanation: input.explanation,
    provider: input.provider
  };
}

function ruleBasedInterpretation(request: string): InterpretedIntent {
  const normalized = request.toLowerCase().replace(/[^a-z0-9\s/-]/g, " ").replace(/\s+/g, " ").trim();
  // Handle explicit repository questions before keyword scoring. These are read-only
  // information requests, not ambiguous navigation or mutation intents.
  if (/\\b(inspect|check|show|summari[sz]e)\\b.*\\b(repository state|repo state|repository status|repo status)\\b/.test(normalized)) {
    return result({
      kind: "information", domain: "local-git", destination: "overview",
      capability: "repository-overview", request, confidence: 0.98,
      explanation: "I’ll inspect the current branch, HEAD, working-tree changes, and upstream status.",
      provider: "rules"
    });
  }
  if (/\\b(how many|count|number of)\\b.*\\b(branch|branches)\\b|\\b(branch|branches)\\b.*\\b(how many|count|number)\\b/.test(normalized)) {
    return result({
      kind: "information", domain: "local-git", destination: "branches",
      capability: "list-branches", request, confidence: 0.99,
      explanation: "I’ll inspect the repository’s local and remote branch references and report the counts.",
      provider: "rules"
    });
  }
  if (/\\b(latest|recent|last)\\b.*\\b(commits?|changes)\\b|\\b(show|list|inspect)\\b.*\\b(commits?|commit history)\\b/.test(normalized)) {
    return result({
      kind: "information", domain: "local-git", destination: "history",
      capability: "recent-commits", request, confidence: 0.96,
      explanation: "I’ll load recent commits and open the commit history workspace.",
      provider: "rules"
    });
  }
  if (/\\b(show|list|inspect|what are)\\b.*\\b(changes|modified files|working tree)\\b/.test(normalized)) {
    return result({
      kind: "information", domain: "local-git", destination: "changes",
      capability: "working-tree-changes", request, confidence: 0.95,
      explanation: "I’ll inspect the working-tree changes and open the Changes workspace.",
      provider: "rules"
    });
  }
  if (!normalized) return result({
    kind: "clarification", domain: "general", capability: "empty-request", request, confidence: 0,
    clarification: "What would you like to accomplish in this repository?",
    explanation: "No request was provided.", provider: "rules"
  });

  const scores = (Object.entries(DESTINATIONS) as Array<[IntentDestination, typeof DESTINATIONS[IntentDestination]]>)
    .map(([destination, config]) => {
      const score = config.terms.reduce((total, term) => {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return total + (new RegExp("(^|\\s)" + escaped + "($|\\s)", "i").test(normalized) ? (term.includes(" ") ? 3 : 2) : 0);
      }, 0);
      return { destination, score, config };
    })
    .sort((a, b) => b.score - a.score);

  const top = scores[0];
  const second = scores[1];
  if (!top || top.score === 0) return result({
    kind: "clarification", domain: "general", capability: "unresolved-capability", request, confidence: 0.2,
    clarification: "Are you asking to inspect repository state, perform a local Git operation, or work with a GitHub resource such as a pull request or issue?",
    explanation: "The request does not clearly map to a supported GitIntent capability.", provider: "rules"
  });

  let destination = top.destination;
  const hasActionVerb = /\b(create|delete|remove|switch|checkout|stage|unstage|commit|stash|apply|pop|drop|merge|rebase|reset|revert|undo|restore|resolve|cherry.pick|fetch|pull|push|publish|close|reopen|assign|review|approve)\b/.test(normalized);
  const isReadRequest = /\b(show|list|view|inspect|find|get|display|what|why|how|which|tell me)\b/.test(normalized);
  const isAction = hasActionVerb && !isReadRequest;
  const isQuestion = /\b(what|why|how|show|list|view|inspect|explain|which|tell me)\b/.test(normalized);
  const ambiguous = second && second.score > 0 && second.score >= top.score * 0.8;
  if (ambiguous && isAction && (top.destination === "operations" || second.destination === "operations")) {
    destination = "operations";
  } else if (ambiguous) return result({
    kind: "clarification", domain: top.config.domain, destination, capability: "ambiguous-routing", request,
    confidence: 0.45, clarification: "Do you mean " + DESTINATIONS[destination].label + " or " + DESTINATIONS[second.destination].label + "?",
    explanation: "More than one Git capability matches the request.", provider: "rules"
  });

  return result({
    kind: isAction ? "operation-request" : "navigation",
    domain: top.config.domain,
    destination,
    capability: destination,
    request,
    confidence: Math.min(0.94, 0.55 + top.score * 0.08),
    explanation: isAction
      ? "This appears to request an action. Phase 6 identifies the intent; the validated planning and approval flow must handle any mutation."
      : isQuestion ? "This request is best handled in the relevant workspace." : "Matched a GitIntent capability.",
    provider: "rules"
  });
}

function parseModelIntent(value: unknown, request: string): InterpretedIntent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const allowedDestinations = Object.keys(DESTINATIONS) as IntentDestination[];
  const destination = allowedDestinations.includes(input.destination as IntentDestination)
    ? input.destination as IntentDestination
    : null;
  const kinds: InterpretedIntent["kind"][] = ["navigation", "operation-request", "information", "clarification", "unsupported"];
  const domains: IntentDomain[] = ["local-git", "github", "general"];
  if (!kinds.includes(input.kind as InterpretedIntent["kind"]) || !domains.includes(input.domain as IntentDomain)) return null;
  const clarification = typeof input.clarificationQuestion === "string" ? input.clarificationQuestion.slice(0, 500) : null;
  if (input.kind === "clarification" && !clarification) return null;
  if (input.kind !== "unsupported" && input.kind !== "clarification" && !destination) return null;
  if (destination && DESTINATIONS[destination].domain !== input.domain) return null;
  const confidence = typeof input.confidence === "number" && Number.isFinite(input.confidence)
    ? Math.max(0, Math.min(1, input.confidence)) : 0.5;
  return result({
    kind: input.kind as InterpretedIntent["kind"],
    domain: input.domain as IntentDomain,
    destination,
    capability: typeof input.capability === "string" ? input.capability.slice(0, 80) : "unknown",
    request,
    confidence,
    clarification,
    explanation: typeof input.explanation === "string" ? input.explanation.slice(0, 500) : "Interpreted request.",
    provider: "llm"
  });
}

export async function interpretIntent(request: string, config: IntentProviderConfig = {}): Promise<InterpretedIntent> {
  const normalizedRequest = request.trim();
  if (!normalizedRequest || normalizedRequest.length > 4000) {
    return result({
      kind: "clarification", domain: "general", capability: "invalid-request", request,
      confidence: 0, clarification: normalizedRequest ? "Please shorten your request to 4,000 characters or fewer." : "Describe what you want to accomplish.",
      explanation: "The request is empty or exceeds the supported length.", provider: "rules"
    });
  }

  const inspectionRequest = /\\b(how many|count|number of)\\b.*\\b(branch|branches)\\b|\\b(branch|branches)\\b.*\\b(how many|count|number)\\b|\\b(latest|recent|last)\\b.*\\b(commits?|changes)\\b|\\b(show|list|inspect)\\b.*\\b(commits?|commit history)\\b|\\b(show|list|inspect|what are)\\b.*\\b(changes|modified files|working tree)\\b|\\b(inspect|check|show|summari[sz]e)\\b.*\\b(repository state|repo state|repository status|repo status)\\b/.test(normalizedRequest.toLowerCase());
  if (inspectionRequest) return ruleBasedInterpretation(normalizedRequest);

  if (!config.baseUrl || !config.model || (config.provider !== "ollama" && !config.apiKey)) {
    return ruleBasedInterpretation(normalizedRequest);
  }

  try {
    const response = await fetch(config.baseUrl.replace(/\/$/, "") + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.apiKey ? { Authorization: "Bearer " + config.apiKey } : {})
      },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: "You are GitIntent's intent router. Classify requests across the full Git and GitHub workflow, not only the currently implemented controls. Never produce shell commands, code, API calls, or execution instructions. Return only JSON with kind (navigation|operation-request|information|clarification|unsupported), domain (local-git|github|general), destination (overview|changes|branches|history|stashes|remotes|tags|operations|pull-requests|issues|releases|actions|null), capability, confidence (0..1), clarificationQuestion (string|null), explanation. Route broad Git concepts to the closest available destination. If a required target or meaning is ambiguous, ask one focused clarification. For requests that ask to change state, use operation-request; they still require a separate validated plan and explicit approval. GitHub destinations are navigation intents only; GitHub authorization/actions are not implemented here."
          },
          { role: "user", content: normalizedRequest }
        ]
      })
    });
    if (!response.ok) return ruleBasedInterpretation(normalizedRequest);
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string") return ruleBasedInterpretation(normalizedRequest);
    const parsed = parseModelIntent(JSON.parse(content), normalizedRequest);
    return parsed ?? ruleBasedInterpretation(normalizedRequest);
  } catch {
    return ruleBasedInterpretation(normalizedRequest);
  }
}
