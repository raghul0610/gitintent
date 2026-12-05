import "@testing-library/jest-dom/vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,describe,expect,it,vi} from "vitest";
import {CloudIntentAssistant} from "./cloud-intent-assistant";
import {askCloudAssistant} from "./cloud-assistant";
vi.mock("./cloud-assistant",async(importOriginal)=>({...(await importOriginal<typeof import("./cloud-assistant")>()),askCloudAssistant:vi.fn(),getProviderCredentialStatus:vi.fn().mockResolvedValue({credential:null,encryptionConfigured:false})}));
const context={repository:"owner/project",branch:"main",defaultBranch:"main",fileCount:24,recentCommits:[{message:"Add login flow",author:"Developer",authoredAt:"2026-12-01T10:00:00Z",sha:"abc123"}]};
const base={confidence:.9,explanation:"I found the relevant repository area.",clarificationQuestion:null,relevantPaths:[],proposal:null,provider:"rules" as const};
function setup(){const onNavigate=vi.fn(),onOpenFile=vi.fn(),onSelectCommit=vi.fn().mockReturnValue(true),onOpenChangedFile=vi.fn().mockResolvedValue(true),onOpenWorkflowRun=vi.fn().mockResolvedValue({run:{id:77,name:"CI",displayTitle:"CI",status:"completed",conclusion:"failure",branch:"main",event:"push",createdAt:"2026-12-05T08:00:00Z",url:"https://github.com/owner/project/actions/runs/77"},jobs:[{id:1,name:"verify",status:"completed",conclusion:"failure",startedAt:null,completedAt:null,steps:[{name:"Typecheck",status:"completed",conclusion:"failure",number:1}]}]});const onRefreshWorkflowRuns=vi.fn().mockResolvedValue([{id:77,name:"CI",displayTitle:"CI",status:"completed",conclusion:"failure",branch:"main",event:"push",createdAt:"2026-12-05T08:00:00Z",url:"https://github.com/owner/project/actions/runs/77"}]);render(<CloudIntentAssistant repositoryId={123} userId="test-user" repositoryName="owner/project" branch="main" workflowRuns={[{id:77,name:"CI",displayTitle:"CI",status:"completed",conclusion:"failure",branch:"main",event:"push",createdAt:"2026-12-05T08:00:00Z",url:"https://github.com/owner/project/actions/runs/77"}]} onNavigate={onNavigate} onOpenFile={onOpenFile} onOpenChangedFile={onOpenChangedFile} onOpenWorkflowRun={onOpenWorkflowRun} onRefreshWorkflowRuns={onRefreshWorkflowRuns} onSelectCommit={onSelectCommit} onSwitchBranch={vi.fn().mockReturnValue(true)} onActionComplete={vi.fn().mockResolvedValue(undefined)}/>);return {onNavigate,onOpenFile,onSelectCommit,onOpenChangedFile,onOpenWorkflowRun,onRefreshWorkflowRuns};}
afterEach(cleanup);
describe("CloudIntentAssistant",()=>{
 it("routes a repository question to the matching workspace",async()=>{
  vi.mocked(askCloudAssistant).mockResolvedValueOnce({context,intent:{...base,kind:"navigation",destination:"history"}});
  const {onNavigate}=setup();
  fireEvent.change(screen.getByLabelText("Ask about this repository"),{target:{value:"show recent commits"}});
  fireEvent.click(screen.getByRole("button",{name:"Send message"}));
  await waitFor(()=>expect(onNavigate).toHaveBeenCalledWith("history"));
  expect(askCloudAssistant).toHaveBeenCalledWith(123,"main","show recent commits","openai","gpt-4o-mini",[]);
  expect(await screen.findByText("Repository context used")).toBeInTheDocument();
 });
 it("shows an operation proposal without executing it and opens suggested files",async()=>{
  vi.mocked(askCloudAssistant).mockResolvedValueOnce({context,intent:{...base,kind:"operation-request",destination:"files",relevantPaths:["src/auth/login.ts"],proposal:{summary:"Review the login flow before changing it.",steps:["Inspect the authentication module."],executable:false,planId:"test-plan"}}});
  const {onNavigate,onOpenFile}=setup();
  fireEvent.change(screen.getByLabelText("Ask about this repository"),{target:{value:"fix login"}});
  fireEvent.click(screen.getByRole("button",{name:"Send message"}));
  expect(await screen.findByText("Proposed plan")).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Confirm operation"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"src/auth/login.ts"}));
  expect(onOpenFile).toHaveBeenCalledWith("src/auth/login.ts");
  expect(onNavigate).not.toHaveBeenCalled();
 });
 it("asks a clarification instead of navigating on ambiguous requests",async()=>{
  vi.mocked(askCloudAssistant).mockResolvedValueOnce({context,intent:{...base,kind:"clarification",destination:"general",clarificationQuestion:"Do you mean branches or pull requests?"}});
  const {onNavigate}=setup();
  fireEvent.change(screen.getByLabelText("Ask about this repository"),{target:{value:"check it"}});
  fireEvent.click(screen.getByRole("button",{name:"Send message"}));
  expect(await screen.findByText("Do you mean branches or pull requests?")).toBeInTheDocument();
  expect(onNavigate).not.toHaveBeenCalled();
 });
 it("opens an explicitly requested workflow run and reports failed steps",async()=>{
  const {onOpenWorkflowRun}=setup();
  fireEvent.change(screen.getByLabelText("Ask about this repository"),{target:{value:"open action run #77"}});
  fireEvent.click(screen.getByRole("button",{name:"Send message"}));
  await waitFor(()=>expect(onOpenWorkflowRun).toHaveBeenCalledWith(77));
  expect(await screen.findByText(/Failed steps: verify → Typecheck/)).toBeInTheDocument();
 });
 it("opens a changed file in the Changes section",async()=>{
  const {onOpenChangedFile}=setup();
  fireEvent.change(screen.getByLabelText("Ask about this repository"),{target:{value:"open changed file src/auth.ts"}});
  fireEvent.click(screen.getByRole("button",{name:"Send message"}));
  await waitFor(()=>expect(onOpenChangedFile).toHaveBeenCalledWith("src/auth.ts"));
 });

 it("finds the earliest successful Actions run from the complete history and opens it",async()=>{
  const {onOpenWorkflowRun,onRefreshWorkflowRuns}=setup();
  onRefreshWorkflowRuns.mockResolvedValueOnce([
   {id:77,name:"CI",displayTitle:"Later CI",status:"completed",conclusion:"success",branch:"main",event:"push",createdAt:"2026-12-05T08:00:00Z",url:"https://github.com/owner/project/actions/runs/77"},
   {id:12,name:"CI",displayTitle:"First CI",status:"completed",conclusion:"success",branch:"main",event:"push",createdAt:"2026-11-01T08:00:00Z",url:"https://github.com/owner/project/actions/runs/12"}
  ]);
  fireEvent.change(screen.getByLabelText("Ask about this repository"),{target:{value:"what was the first successful action"}});
  fireEvent.click(screen.getByRole("button",{name:"Send message"}));
  await waitFor(()=>expect(onRefreshWorkflowRuns).toHaveBeenCalledWith(true));
  await waitFor(()=>expect(onOpenWorkflowRun).toHaveBeenCalledWith(12));
  expect(await screen.findByText(/First CI \(run #12\)/)).toBeInTheDocument();
 });

});
