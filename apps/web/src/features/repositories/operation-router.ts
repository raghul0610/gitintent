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

  function createPlan(request: { target: "local-agent"; operation: GitOperation }): Promise<GitOperationPlan>;
  function createPlan(request: { target: "github-cloud"; operation: CloudFileCommitOperation }): Promise<CloudPlanResponse>;
  function createPlan(request: GitOperationRequest): Promise<GitOperationPlan | CloudPlanResponse> {
    if (request.target === "local-agent") return localAdapter().createPlan(request.operation);
    const operation = request.operation;
    return createCloudOperationPlan({
      repositoryId: operation.repositoryId,
      branch: operation.branch,
      summary: operation.summary,
      commitMessage: operation.commitMessage,
      files: operation.files
    });
  }

  function executePlan(request: { target: "local-agent"; operation: GitOperation }, planId: string, approved: boolean): Promise<GitOperationResult>;
  function executePlan(request: { target: "github-cloud"; operation: CloudFileCommitOperation }, planId: string, approved: boolean): Promise<CloudExecutionResponse>;
  function executePlan(request: GitOperationRequest, planId: string, approved: boolean): Promise<GitOperationResult | CloudExecutionResponse> {
    if (!approved) throw new OperationRoutingError("Explicit approval is required before execution.");
    if (request.target === "local-agent") return localAdapter().executePlan(planId, approved);
    return approveCloudOperation(planId);
  }

  async function rejectPlan(request: GitOperationRequest, planId: string): Promise<void> {
    if (request.target === "local-agent") return localAdapter().rejectPlan(planId);
    const result = await rejectCloudOperation(planId);
    if (!result.success) throw new OperationRoutingError("The cloud operation plan could not be rejected.");
  }

  return { createPlan, executePlan, rejectPlan };
}

export type { GitExecutionTarget };
