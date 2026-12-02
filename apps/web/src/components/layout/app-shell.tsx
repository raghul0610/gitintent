import { useState } from "react";
import type { ConnectedRepository } from "../../features/auth";
import { useAuth,GitHubAppInstallation } from "../../features/auth";
import { CloudRepositoryWorkspace } from "../../features/repositories/cloud-repository-workspace";
import { Badge,Button,Icon } from "../ui";
function Brand(){return <a href="/" className="flex min-w-0 items-center gap-3" aria-label="GitIntent workspace home"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface-hover text-accent"><Icon name="branch" size="lg"/></span><span className="truncate font-display text-xl font-bold tracking-tight text-ink">GitIntent</span></a>}
export function AppShell(){
 const {user,signOut}=useAuth();const [repository,setRepository]=useState<ConnectedRepository|null>(null);const [selecting,setSelecting]=useState(true);
 function selectRepository(value:ConnectedRepository){setRepository(value);setSelecting(false)}
 function switchRepository(){setRepository(null);setSelecting(true)}
 return <div className="flex h-screen min-h-[560px] min-w-[320px] flex-col overflow-hidden bg-canvas text-ink">
  <header className="z-20 flex h-16 shrink-0 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6"><div className="flex min-w-0 items-center gap-4"><Brand/><span className="hidden h-6 w-px bg-line md:block"/><nav aria-label="Breadcrumb" className="hidden min-w-0 md:block"><ol className="flex items-center gap-2 text-xs text-ink-muted"><li>Workspace</li><li><Icon name="chevronRight" size="sm"/></li><li className="truncate text-ink-secondary">{repository?.full_name??"Repositories"}</li></ol></nav></div><div className="flex shrink-0 items-center gap-2">{repository?<Badge tone="success">{repository.repository_name}</Badge>:<Badge tone="warning">No repository selected</Badge>}<span className="hidden max-w-44 truncate text-xs text-ink-muted lg:inline" title={user?.email??undefined}>{user?.email}</span><Button variant="ghost" size="sm" onClick={()=>void signOut().catch(()=>undefined)}>Sign out</Button></div></header>
  {selecting?<main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8"><div className="mx-auto w-full max-w-[1400px]"><div className="mb-6"><p className="mb-2 font-mono text-[10px] uppercase tracking-[.18em] text-ink-muted">GitHub repository access</p><h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Repositories</h1><p className="mt-2 text-sm text-ink-secondary">Choose the repository you want to work with in this session.</p></div><GitHubAppInstallation onRepositorySelected={selectRepository}/></div></main>:repository?<main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6 lg:p-7"><CloudRepositoryWorkspace repository={repository} onSwitchRepository={switchRepository}/></main>:null}
  <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface/80 px-4 text-[10px] text-ink-muted sm:px-6"><span>{repository?`GitHub repository · ${repository.full_name}`:"No repository selected"}</span><span className="font-mono">GITINTENT · 0.1.0</span></footer>
 </div>
}
