import { useEffect, useState } from "react";
import { listConnectedRepositories } from "./connected-repositories";
import { connectSelectedRepositories, getGitHubAppInstallUrl, listGitHubAppInstallations, listInstalledRepositories, type AppInstallation, type InstalledRepository } from "./github-app";

export function GitHubAppInstallation(){
 const [installations,setInstallations]=useState<AppInstallation[]>([]);
 const [installationId,setInstallationId]=useState<number|null>(null);
 const [repositories,setRepositories]=useState<InstalledRepository[]>([]);
 const [selected,setSelected]=useState<number[]>([]);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const [notice,setNotice]=useState<string|null>(null);
 async function loadInstallations(){
  setLoading(true);setError(null);
  try{const result=await listGitHubAppInstallations();setInstallations(result.installations);const active=result.installations.find(x=>!x.suspended_at);setInstallationId(current=>current&&result.installations.some(x=>x.installation_id===current)?current:active?.installation_id??null);}
  catch(e){setError(e instanceof Error?e.message:"Could not load GitHub App installations.");}
  finally{setLoading(false);}
 }
 async function loadRepositories(id:number){
  setLoading(true);setError(null);setNotice(null);
  try{const [result,connected]=await Promise.all([listInstalledRepositories(id),listConnectedRepositories()]);setRepositories(result.repositories);setSelected(connected.filter(x=>x.github_installation_id===id).map(x=>x.github_repository_id));}
  catch(e){setRepositories([]);setSelected([]);setError(e instanceof Error?e.message:"Could not load repositories.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void loadInstallations()},[]);
 useEffect(()=>{if(installationId!==null)void loadRepositories(installationId);else setRepositories([])},[installationId]);
 async function install(){
  setLoading(true);setError(null);
  try{const {url}=await getGitHubAppInstallUrl();window.location.assign(url)}
  catch(e){setError(e instanceof Error?e.message:"Could not start installation.");setLoading(false)}
 }
 async function connect(){
  if(installationId===null)return;setLoading(true);setError(null);setNotice(null);
  try{const result=await connectSelectedRepositories(installationId,selected);setNotice(result.connected+" repository/repositories connected to this workspace.")}
  catch(e){setError(e instanceof Error?e.message:"Could not connect selected repositories.")}
  finally{setLoading(false)}
 }
 return <section className="w-full max-w-4xl rounded-2xl border border-line bg-surface p-6">
  <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">GitHub App access</p><h2 className="mt-2 font-display text-xl font-semibold">Connect repositories</h2><p className="mt-2 max-w-2xl text-sm text-ink-secondary">Install GitIntent Cloud on a GitHub account. GitIntent only lists repositories granted to that installation.</p></div><button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={loading} onClick={()=>void install()}>Install GitIntent Cloud</button></div>
  <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-medium">GitHub installations</h3><button className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-secondary disabled:opacity-50" disabled={loading} onClick={()=>void loadInstallations()}>Refresh</button></div>
  {installations.length? <select aria-label="GitHub account installation" className="mt-3 w-full max-w-md rounded-lg border border-line bg-canvas px-3 py-2 text-sm" value={installationId??""} onChange={e=>setInstallationId(Number(e.target.value))}>{installations.map(x=><option key={x.installation_id} value={x.installation_id}>{x.account_login} ({x.account_type}){x.suspended_at?" — suspended":""}</option>)}</select>:<p className="mt-3 rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted">No GitHub App installation is linked yet. Install GitIntent Cloud to continue.</p>}
  {installationId!==null?<><div className="mt-6 flex items-center justify-between gap-3"><h3 className="text-sm font-medium">Repositories available to this installation</h3><span className="text-xs text-ink-muted">{repositories.length} found</span></div>
   {loading?<p className="mt-4 text-sm text-ink-muted">Loading…</p>:repositories.length?<div className="mt-3 max-h-96 divide-y divide-line overflow-auto rounded-lg border border-line">{repositories.map(r=><label key={r.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-surface-hover"><input type="checkbox" checked={selected.includes(r.id)} onChange={e=>setSelected(current=>e.target.checked?[...current,r.id]:current.filter(id=>id!==r.id))}/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{r.full_name}</span><span className="text-xs text-ink-muted">{r.visibility} · {r.default_branch||"No default branch"}</span></span><a href={r.html_url} target="_blank" rel="noreferrer" className="text-xs text-accent hover:underline" onClick={e=>e.stopPropagation()}>GitHub</a></label>)}</div>:<p className="mt-3 rounded-lg border border-dashed border-line p-4 text-sm text-ink-muted">No repositories were returned. Check which repositories were selected during GitHub App installation.</p>}
   <button className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={loading||selected.length===0} onClick={()=>void connect()}>Connect selected ({selected.length})</button>
  </>:null}
  {notice?<p role="status" className="mt-3 text-sm text-success">{notice}</p>:null}{error?<p role="alert" className="mt-3 text-sm text-danger">{error}</p>:null}
 </section>
}
