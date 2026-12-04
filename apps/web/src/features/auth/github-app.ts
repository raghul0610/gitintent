import { supabase } from "./supabase";
export interface InstalledRepository { id:number; name:string; full_name:string; private:boolean; visibility:"public"|"private"|"internal"; default_branch:string; html_url:string; owner:{login:string}; installation_id:number; }
export interface AppInstallation { installation_id:number; account_login:string; account_type:"User"|"Organization"; repository_selection:"all"|"selected"; suspended_at:string|null; }
async function request<T>(action:string,options:{method?:"GET"|"POST";query?:Record<string,string>;body?:unknown}={}):Promise<T>{
 if(!supabase)throw new Error("Supabase is not configured.");
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw new Error("Sign in before managing GitHub App installations.");
 const url=new URL(import.meta.env.VITE_SUPABASE_URL+"/functions/v1/github-app-install");
 url.searchParams.set("action",action);for(const [k,v] of Object.entries(options.query??{}))url.searchParams.set(k,v);
 const response=await fetch(url,{method:options.method??"GET",headers:{Authorization:"Bearer "+session.access_token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},...(options.method==="POST"?{body:JSON.stringify(options.body??{})}:{})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error??"GitHub App request failed ("+response.status+").");
 return result as T;
}
export function getGitHubAppInstallUrl(){return request<{url:string}>("start")}
export function completeGitHubAppInstallation(installationId:number,state:string){return request<{installation:AppInstallation}>("complete",{method:"POST",body:{installation_id:installationId,state}})}
export function listGitHubAppInstallations(){return request<{installations:AppInstallation[]}>("installations")}
export function listInstalledRepositories(installationId:number){return request<{installation:AppInstallation;repositories:InstalledRepository[]}>("repositories",{query:{installation_id:String(installationId)}})}
export function connectSelectedRepositories(installationId:number,repositoryIds:number[]){return request<{connected:number}>("connect",{method:"POST",body:{installation_id:installationId,repository_ids:repositoryIds}})}
