import "@testing-library/jest-dom/vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import type {ConnectedRepository} from "../auth/connected-repositories";
import {CloudRepositoryWorkspace} from "./cloud-repository-workspace";
import {getCloudBranches,getCloudCommits,getCloudFile,getCloudPullRequests,getCloudTree,compareCloudBranches,getCloudIssues,getCloudReleases,getCloudWorkflowRuns,rerunFailedWorkflowJobs} from "./github-cloud-workspace";
vi.mock("../../components/layout/operation-activity-bar",()=>({OperationActivityBar:()=>null}));
vi.mock("./github-cloud-workspace",async(importOriginal)=>({
 ...(await importOriginal<typeof import("./github-cloud-workspace")>()),
 getCloudBranches:vi.fn(),getCloudCommits:vi.fn(),getCloudFile:vi.fn(),getCloudPullRequests:vi.fn(),getCloudTree:vi.fn(),compareCloudBranches:vi.fn(),getCloudIssues:vi.fn(),getCloudReleases:vi.fn(),getCloudWorkflowRuns:vi.fn(),rerunFailedWorkflowJobs:vi.fn()
}));
const repository:ConnectedRepository={id:"row",github_repository_id:123,github_installation_id:456,full_name:"owner/project",owner_login:"owner",repository_name:"project",default_branch:"main",visibility:"private",html_url:"https://github.com/owner/project",created_at:"2026-12-02T00:00:00Z",updated_at:"2026-12-02T00:00:00Z"};
beforeEach(()=>{
 vi.mocked(getCloudBranches).mockResolvedValue({branches:[{name:"main",protected:true,commit:{sha:"abc12345",message:"Initial",authoredAt:"2026-12-01T00:00:00Z"}},{name:"feature/demo",protected:false,commit:{sha:"def12345",message:"Feature",authoredAt:"2026-12-02T00:00:00Z"}}]});
 vi.mocked(getCloudTree).mockResolvedValue({entries:[{path:"src/App.tsx",type:"blob",size:20,sha:"blob1"},{path:"README.md",type:"blob",size:10,sha:"blob2"}],truncated:false});
 vi.mocked(getCloudCommits).mockResolvedValue({commits:[{sha:"abc12345",shortSha:"abc1234",message:"Initial commit",author:"Developer",authoredAt:"2026-12-01T00:00:00Z",url:"https://github.com/owner/project/commit/abc12345",parents:[]}]});
 vi.mocked(getCloudPullRequests).mockResolvedValue({pullRequests:[]});
 vi.mocked(getCloudIssues).mockResolvedValue({issues:[]});
 vi.mocked(getCloudReleases).mockResolvedValue({releases:[]});
 vi.mocked(getCloudWorkflowRuns).mockResolvedValue({workflowRuns:[{id:9001,name:"CI",displayTitle:"CI",status:"completed",conclusion:"failure",branch:"main",event:"push",createdAt:"2026-12-03T00:00:00Z",url:"https://github.com/owner/project/actions/runs/9001"}]});
 vi.mocked(rerunFailedWorkflowJobs).mockResolvedValue({success:true,workflowRun:{id:9001,name:"CI",displayTitle:"CI",status:"queued",conclusion:null,branch:"main",event:"push",createdAt:"2026-12-03T00:00:00Z",url:"https://github.com/owner/project/actions/runs/9001"}});
 vi.mocked(getCloudFile).mockResolvedValue({file:{path:"src/App.tsx",sha:"blob1",size:20,content:"export default function App() {}",encoding:"utf-8"}});
 vi.mocked(compareCloudBranches).mockResolvedValue({base:"main",head:"feature/demo",status:"ahead",aheadBy:1,behindBy:0,files:[{filename:"src/App.tsx",status:"modified",additions:2,deletions:1,changes:3,patch:"-old\n+new"}]});
});
afterEach(cleanup);
describe("CloudRepositoryWorkspace",()=>{
 it("loads repository overview data",async()=>{
  render(<CloudRepositoryWorkspace repository={repository} userId="test-user" onSwitchRepository={vi.fn()}/>);
  expect(await screen.findByText("Initial commit")).toBeInTheDocument();
  expect(screen.getByText("owner/project")).toBeInTheDocument();
  expect(screen.getByText("Repository files")).toBeInTheDocument();
 });
 it("previews a selected source file without enabling edits",async()=>{
  render(<CloudRepositoryWorkspace repository={repository} userId="test-user" onSwitchRepository={vi.fn()}/>);
  fireEvent.click(await screen.findByRole("button",{name:"Files"}));
  fireEvent.click(await screen.findByRole("button",{name:/src\/App\.tsx/}));
  expect(await screen.findByText("export default function App() {}")).toBeInTheDocument();
  expect(screen.getByText(/read only/)).toBeInTheDocument();
 });
 it("renders the commit graph and selected commit details",async()=>{
  render(<CloudRepositoryWorkspace repository={repository} userId="test-user" onSwitchRepository={vi.fn()}/>);
  fireEvent.click(await screen.findByRole("button",{name:"Commit graph"}));
  expect(screen.getAllByText("Commit graph").length).toBeGreaterThan(0);
  expect(screen.getByText(/parent|root commit/)).toBeInTheDocument();
  expect(screen.getByRole("link",{name:"Open commit on GitHub"})).toHaveAttribute("href","https://github.com/owner/project/commit/abc12345");
 });
 it("exposes the approval-first Operations workspace without offering unsupported cloud mutations",async()=>{
  render(<CloudRepositoryWorkspace repository={repository} userId="test-user" onSwitchRepository={vi.fn()}/>);
  fireEvent.click(await screen.findByRole("button",{name:"Operations"}));
  expect(screen.getByRole("heading",{name:"GitHub operations"})).toBeInTheDocument();
  expect(screen.getByText(/Open Intent Assistant and describe the desired GitHub action/)).toBeInTheDocument();
  expect(screen.getByText(/Approve \/ merge pull request/)).toBeInTheDocument();
  expect(screen.getByText(/Submit PR review \/ request changes/)).toBeInTheDocument();
 });
 it("requires confirmation before rerunning failed workflow jobs",async()=>{
  render(<CloudRepositoryWorkspace repository={repository} userId="test-user" onSwitchRepository={vi.fn()}/>);
  fireEvent.click(await screen.findByRole("button",{name:"Actions"}));
  fireEvent.click(await screen.findByRole("button",{name:"Rerun failed jobs"}));
  expect(screen.getByText(/Rerun failed jobs for run #9001/)).toBeInTheDocument();
  expect(rerunFailedWorkflowJobs).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:"Confirm rerun"}));
  await waitFor(()=>expect(rerunFailedWorkflowJobs).toHaveBeenCalledWith(123,9001));
 });
 it("compares a selected branch with the default branch",async()=>{
  render(<CloudRepositoryWorkspace repository={repository} userId="test-user" onSwitchRepository={vi.fn()}/>);
  await screen.findByRole("option",{name:"feature/demo"});
  fireEvent.change(screen.getByLabelText("Branch / ref"),{target:{value:"feature/demo"}});
  await waitFor(()=>expect(screen.getAllByText("Browsing: feature/demo").length).toBeGreaterThan(0));
  fireEvent.click(screen.getByRole("button",{name:"Changes"}));
  await waitFor(()=>expect(compareCloudBranches).toHaveBeenCalledWith(123,"main","feature/demo"));
  expect(await screen.findByText("src/App.tsx")).toBeInTheDocument();
 });
});
