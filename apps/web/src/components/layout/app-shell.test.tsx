import "@testing-library/jest-dom/vitest";
import { cleanup,fireEvent,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { AuthProvider } from "../../features/auth/auth-provider";
import type { ConnectedRepository } from "../../features/auth";
import { AppShell } from "./app-shell";

vi.mock("../../features/auth",async(importOriginal)=>{
 const actual=await importOriginal<typeof import("../../features/auth")>();
 return {...actual,GitHubAppInstallation:({onRepositorySelected}:{onRepositorySelected:(repository:ConnectedRepository)=>void})=><button onClick={()=>onRepositorySelected({
  id:"repo-row",github_repository_id:123,github_installation_id:456,full_name:"owner/project",owner_login:"owner",repository_name:"project",default_branch:"main",visibility:"private",html_url:"https://github.com/owner/project",created_at:"2026-12-02T00:00:00Z",updated_at:"2026-12-02T00:00:00Z"
 })}>Select test repository</button>};
});

afterEach(cleanup);
describe("AppShell",()=>{
 it("shows repository selection before a repository is connected",()=>{
  render(<AuthProvider><AppShell/></AuthProvider>);
  expect(screen.getByRole("heading",{name:"Repositories"})).toBeInTheDocument();
  expect(screen.getByText("Choose the repository you want to work with in this session.")).toBeInTheDocument();
 });
 it("opens the cloud workspace after repository selection",()=>{
  render(<AuthProvider><AppShell/></AuthProvider>);
  fireEvent.click(screen.getByRole("button",{name:"Select test repository"}));
  expect(screen.getByRole("heading",{name:"owner/project"})).toBeInTheDocument();
  expect(screen.getByRole("navigation",{name:"Repository workspace sections"})).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Switch repository"})).toBeInTheDocument();
 });
});
