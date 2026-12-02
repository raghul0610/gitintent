import { useEffect, useState } from "react";
import { completeGitHubAppInstallation } from "./github-app";

export function GitHubAppCallback(){
 const [message,setMessage]=useState("Verifying GitHub App installation…");
 const [failed,setFailed]=useState(false);
 const [active,setActive]=useState(false);
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  const rawId=params.get("installation_id"),state=params.get("state"),setupAction=params.get("setup_action");
  if(!rawId&&!state)return;
  setActive(true);
  if(setupAction==="request"){setMessage("The installation request was sent to the account owner for approval.");return}
  const id=Number(rawId);
  if(!Number.isSafeInteger(id)||id<=0||!state){setFailed(true);setMessage("GitHub returned an incomplete installation response. Start the installation again.");return}
  let cancelled=false;
  void completeGitHubAppInstallation(id,state).then(result=>{
   if(cancelled)return;
   setMessage("GitIntent Cloud is installed for "+result.installation.account_login+". You can now choose repositories.");
   const clean=new URL(window.location.href);clean.searchParams.delete("installation_id");clean.searchParams.delete("state");clean.searchParams.delete("setup_action");clean.searchParams.set("github_app","connected");window.history.replaceState({}, "", clean);
  }).catch(error=>{if(cancelled)return;setFailed(true);setMessage(error instanceof Error?error.message:"Could not verify the GitHub App installation.")});
  return()=>{cancelled=true};
 },[]);
 if(!active)return null;
 return <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-5"><section className="w-full max-w-lg rounded-2xl border border-line bg-surface p-7 shadow-2xl"><p className="font-mono text-xs uppercase tracking-[0.18em] text-ink-muted">GitIntent Cloud</p><h1 className="mt-3 font-display text-2xl font-semibold">GitHub App installation</h1><p role="status" className={`mt-3 text-sm leading-6 ${failed?"text-danger":"text-ink-secondary"}`}>{message}</p><button className="mt-6 rounded-lg border border-line px-4 py-2 text-sm" onClick={()=>{window.location.href="/"}}>Return to GitIntent</button></section></div>
}
