import type { GitOperation, GitOperationPlan, GitOperationResult, GitExecutionTarget } from "@gitintent/shared-contracts";

export interface GitOperationAdapter {
  createPlan(operation: GitOperation): Promise<GitOperationPlan>;
  executePlan(planId: string, approved: boolean): Promise<GitOperationResult>;
  rejectPlan(planId: string): Promise<void>;
}

export class OperationRoutingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OperationRoutingError";
  }
}

/**
 * Selects the execution environment explicitly. The intent/model layer never
 * chooses or overrides this target; the active repository workspace supplies it.
 */
export function createGitOperationRouter(adapters: Partial<Record<GitExecutionTarget, GitOperationAdapter>>) {
  function adapterFor(target: GitExecutionTarget, operation: GitOperation): GitOperationAdapter {
    if (target === "github-cloud" && operation.type.startsWith("remote-")) {
      throw new OperationRoutingError("Fetch, pull and push require a local Git working tree. Switch to the paired Local workspace.");
    }
    const adapter = adapters[target];
    if (!adapter) throw new OperationRoutingError(`The ${target === "local-agent" ? "local" : "cloud"} Git operation adapter is unavailable.`);
    return adapter;
  }

  return {
    createPlan: (target: GitExecutionTarget, operation: GitOperation) => adapterFor(target, operation).createPlan(operation),
    executePlan: (target: GitExecutionTarget, operation: GitOperation, planId: string, approved: boolean) =>
      adapterFor(target, operation).executePlan(planId, approved),
    rejectPlan: (target: GitExecutionTarget, operation: GitOperation, planId: string) =>
      adapterFor(target, operation).rejectPlan(planId)
  };
}
