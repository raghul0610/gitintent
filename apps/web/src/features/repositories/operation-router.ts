import type {
  CloudFileCommitOperation,
  GitExecutionTarget,
  GitOperation,
  GitOperationPlan,
  GitOperationRequest,
  GitOperationResult
} from "@gitintent/shared-contracts";
import {
  approveCloudOperation,
  createCloudOperationPlan,
  rejectCloudOperation,
  type CloudOperationPlan
} from "./cloud-operations";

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

type CloudPlanResponse = { plan: CloudOperationPlan; runId: string };
type CloudExecutionResponse = Awaited<ReturnType<typeof approveCloudOperation>>;

/**
 * The active workspace supplies the execution target. Model output is limited
 * to operation intent and cannot select an adapter or construct a command.
 */
export function createGitOperationRouter(adapters: Partial<Record<"local-agent", GitOperationAdapter>>) {
  function localAdapter() {
    const adapter = adapters["local-agent"];
    if (!adapter) throw new OperationRoutingError("The local Git operation adapter is unavailable.");
    return adapter;
  }

  return {
    createPlan(request: GitOperationRequest): Promise<GitOperationPlan | CloudPlanResponse> {
      if (request.target === "local-agent") return localAdapter().createPlan(request.operation);
      const operation: CloudFileCommitOperation = request.operation;
      return createCloudOperationPlan({
        repositoryId: operation.repositoryId,
        branch: operation.branch,
        summary: operation.summary,
        commitMessage: operation.commitMessage,
        files: operation.files
      });
    },

    executePlan(request: GitOperationRequest, planId: string, approved: boolean): Promise<GitOperationResult | CloudExecutionResponse> {
      if (!approved) throw new OperationRoutingError("Explicit approval is required before execution.");
      if (request.target === "local-agent") return localAdapter().executePlan(planId, approved);
      return approveCloudOperation(planId);
    },

    async rejectPlan(request: GitOperationRequest, planId: string): Promise<void> {
      if (request.target === "local-agent") return localAdapter().rejectPlan(planId);
      const result = await rejectCloudOperation(planId);
      if (!result.success) throw new OperationRoutingError("The cloud operation plan could not be rejected.");
    }
  };
}

export type { GitExecutionTarget };
