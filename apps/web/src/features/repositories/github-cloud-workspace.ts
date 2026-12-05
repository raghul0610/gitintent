import { supabase } from "../auth/supabase";
export interface CloudTreeEntry { path:string; type:"blob"|"tree"; size?:number; sha:string }
export interface CloudBranch { name:string; protected:boolean; commit:{sha:string;message:string;authoredAt:string|null} }
export interface CloudCommit { sha:string; shortSha:string; message:string; author:string; authoredAt:string|null; url:string; parents:string[] }
export interface CloudCommitFile { filename:string; status:string; additions:number; deletions:number; changes:number; patch:string|null; previousFilename?:string }
export interface CloudCommitDetails { sha:string; total:number; additions:number; deletions:number; files:CloudCommitFile[] }
export interface CloudFile { path:string; sha:string; size:number; content:string; encoding:string }
export interface CloudChangedFile { filename:string; status:string; additions:number; deletions:number; changes:number; patch:string|null; previousFilename?:string }
export interface CloudComparison { base:string; head:string; status:string; aheadBy:number; behindBy:number; files:CloudChangedFile[] }
export interface CloudPullRequest { number:number; title:string; state:string; draft:boolean; author:string; updatedAt:string; url:string; head:string; base:string }
export interface CloudIssue { number:number; title:string; state:"open"|"closed"; author:string; updatedAt:string; url:string; labels:string[]; comments:number; isPullRequest:boolean }
export interface CloudRelease { id:number; name:string; tagName:string; draft:boolean; prerelease:boolean; publishedAt:string|null; url:string; body:string }
export interface CloudWorkflowRun { id:number; name:string; displayTitle:string; status:string; conclusion:string|null; branch:string; event:string; createdAt:string; url:string }
async function request<T>(action:string,id:number,params:Record<string,string>={},method:"GET"|"POST"="GET"):Promise<T>{
 if(!supabase)throw new Error("Supabase is not configured.");
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw new Error("Your GitIntent session has expired. Sign in again.");
 const baseUrl=import.meta.env.VITE_SUPABASE_URL?.trim(),key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
 if(!baseUrl||!key)throw new Error("Supabase environment configuration is missing.");
 const url=new URL(baseUrl+"/functions/v1/github-app-install");url.searchParams.set("action",action);url.searchParams.set("repository_id",String(id));
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const response=await fetch(url,{method,headers:{Authorization:"Bearer "+session.access_token,apikey:key,"Content-Type":"application/json"}});
 const result=await response.json().catch(()=>({})) as {error?:string}&T;
 if(!response.ok)throw new Error(result.error??`GitHub workspace request failed (${response.status}).`);
 return result;
}
export const getCloudTree=(id:number,ref:string)=>request<{entries:CloudTreeEntry[];truncated:boolean}>("workspace-tree",id,{ref});
export const getCloudBranches=(id:number)=>request<{branches:CloudBranch[]}>("workspace-branches",id);
export const getCloudCommitAtOrdinal=(id:number,ref:string,ordinal:number)=>request<{commit:CloudCommit|null;total:number;ordinal:number}>("workspace-commit-at",id,{ref,ordinal:String(ordinal)});
export const getCloudCommits=(id:number,ref:string)=>request<{commits:CloudCommit[]}>("workspace-commits",id,{ref});
export const getCloudCommitDetails=(id:number,sha:string)=>request<{details:CloudCommitDetails}>("workspace-commit-details",id,{sha});
export const getCloudFile=(id:number,ref:string,path:string)=>request<{file:CloudFile}>("workspace-file",id,{ref,path});
export const compareCloudBranches=(id:number,base:string,head:string)=>request<CloudComparison>("workspace-compare",id,{base,head});
export const getCloudPullRequests=(id:number)=>request<{pullRequests:CloudPullRequest[]}>("workspace-pulls",id);

export const getCloudIssues=(id:number)=>request<{issues:CloudIssue[]}>("workspace-issues",id);
export const getCloudReleases=(id:number)=>request<{releases:CloudRelease[]}>("workspace-releases",id);
export const getCloudWorkflowRuns=(id:number,all=false)=>request<{workflowRuns:CloudWorkflowRun[];historyComplete?:boolean;historyCount?:number}>("workspace-workflow-runs",id,all?{all:"true"}:{});
export interface CloudWorkflowJob { id:number; name:string; status:string; conclusion:string|null; startedAt:string|null; completedAt:string|null; steps:Array<{name:string;status:string;conclusion:string|null;number:number}> }
export interface CloudWorkflowRunDetails { run:CloudWorkflowRun; jobs:CloudWorkflowJob[] }
export const getCloudWorkflowRunDetails=(id:number,runId:number)=>request<CloudWorkflowRunDetails>("workspace-workflow-run-details",id,{run_id:String(runId)});
export const rerunFailedWorkflowJobs=(id:number,runId:number)=>request<{success:boolean;workflowRun:CloudWorkflowRun}>("workspace-rerun-failed-jobs",id,{run_id:String(runId)},"POST");
