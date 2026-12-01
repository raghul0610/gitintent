export { RepositoryConnectDialog } from "./repository-connect-dialog";
export { RepositoryWorkspace } from "./repository-workspace";
export {
  discoverLocalRepository,
  getLocalAgentHealth,
  refreshLocalRepository,
  fetchRepositoryBranches,
  fetchRepositoryCommits,
  fetchRepositoryDiff,
  fetchRepositoryStashes,
  fetchRepositoryRemotes,
  fetchRepositoryTags,
  createRepositoryOperationPlan,
  executeRepositoryOperation
} from "./local-agent-client";
