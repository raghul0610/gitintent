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
  executeRepositoryOperation,
  interpretRepositoryIntent
} from "./local-agent-client";
