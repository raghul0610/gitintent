import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight, Check, ChevronRight, CircleDot, GitBranch, GitCommitHorizontal, GitMerge, Github, LockKeyhole, ShieldCheck, Sparkles, Workflow, Zap } from "lucide-react";
import { useAuth } from "./auth-provider";
import SideRays from "../../components/visuals/side-rays";
import "./landing-page.css";

const capabilities = [
 { eyebrow: "01 / UNDERSTAND", title: "Start with the outcome.", description: "Describe what needs to happen in plain language. GitIntent reads the objective, repository context and constraints before it proposes a plan.", prompt: "Create an issue for the login timeout and assign it to me.", icon: Sparkles, steps: ["Parse intent", "Resolve repository context", "Identify target issue action"] },
 { eyebrow: "02 / PLAN", title: "See the path before it runs.", description: "Turn intent into a structured sequence of GitHub operations. Review the target, parameters and expected state before execution.", prompt: "Open a pull request from feature/auth-refresh into main.", icon: Workflow, steps: ["Inspect branch state", "Build operation plan", "Validate permissions"] },
 { eyebrow: "03 / EXECUTE", title: "Make real changes. Safely.", description: "Execute supported actions through GitHub's cloud APIs. Mutations stay behind explicit approval, then GitIntent verifies the resulting state.", prompt: "Merge the approved pull request after checks pass.", icon: ShieldCheck, steps: ["Request approval", "Execute via GitHub API", "Verify resulting state"] }
];

function BranchPreview() {
 return <div className="gi-branch-card">
  <div className="gi-branch-top"><span><span className="gi-live-dot" /> LIVE WORKFLOW PREVIEW</span><span className="gi-branch-repo"><Github size={13} /> acme / storefront</span></div>
  <div className="gi-graph">
   <svg viewBox="0 0 620 300" role="img" aria-label="Git branching workflow from intent through feature branch, review and merge">
    <defs><linearGradient id="branchGlow" x1="0" x2="1"><stop stopColor="#ff7a18" /><stop offset="1" stopColor="#ffc078" /></linearGradient></defs>
    <path className="gi-branch-line gi-line-main" d="M52 150 H568" />
    <path className="gi-branch-line gi-line-feature" d="M170 150 C220 150 205 70 275 70 H390 C455 70 435 150 495 150" />
    <path className="gi-branch-line gi-line-review" d="M275 70 C320 70 300 235 390 235 H470 C505 235 500 150 535 150" />
    <path className="gi-branch-line gi-line-dash" d="M52 150 H170 M495 150 H568" />
    <g className="gi-node gi-node-start"><circle cx="52" cy="150" r="17" /><path d="M46 150h12M52 144v12" /></g>
    <g className="gi-node gi-node-feature"><circle cx="275" cy="70" r="16" /><path d="M275 61v18M266 70h18" /></g>
    <g className="gi-node gi-node-review"><circle cx="390" cy="235" r="16" /><path d="m383 235 5 5 10-11" /></g>
    <g className="gi-node gi-node-merge"><circle cx="535" cy="150" r="18" /><path d="m527 150 6 6 11-13" /></g>
    <g className="gi-label"><text x="52" y="190" textAnchor="middle">INTENT</text><text x="275" y="38" textAnchor="middle">FEATURE BRANCH</text><text x="390" y="272" textAnchor="middle">REVIEW</text><text x="535" y="190" textAnchor="middle">VERIFIED</text></g>
    <g className="gi-commit-dots"><circle cx="130" cy="150" r="4" /><circle cx="218" cy="150" r="4" /><circle cx="340" cy="70" r="4" /><circle cx="445" cy="70" r="4" /><circle cx="450" cy="235" r="4" /></g>
   </svg>
   <div className="gi-graph-caption"><span><i className="gi-key gi-key-main" /> main</span><span><i className="gi-key gi-key-feature" /> feature/auth-refresh</span><span><i className="gi-key gi-key-review" /> review path</span></div>
  </div>
  <div className="gi-plan-preview">
   <div className="gi-plan-heading"><span>PROPOSED OPERATION</span><span className="gi-plan-state"><LockKeyhole size={11} /> Approval required</span></div>
   <div className="gi-plan-prompt">“Prepare and merge the authentication fix.”</div>
   <div className="gi-plan-steps"><span><Check size={13} /> Context resolved</span><span><Check size={13} /> Permissions checked</span><span><CircleDot size={13} /> Awaiting approval</span></div>
  </div>
 </div>;
}

export function LandingPage() {
 const { signInWithGitHub, error } = useAuth();
 const [active, setActive] = useState(0);
 const [signingIn, setSigningIn] = useState(false);
 useEffect(() => { document.documentElement.classList.add("gi-landing-active"); document.body.classList.add("gi-landing-active"); return () => { document.documentElement.classList.remove("gi-landing-active"); document.body.classList.remove("gi-landing-active"); }; }, []);
 useEffect(() => { const id = window.setInterval(() => setActive(value => (value + 1) % capabilities.length), 5200); return () => window.clearInterval(id); }, []);
 async function signIn() { if (signingIn) return; setSigningIn(true); try { await signInWithGitHub(); } catch { setSigningIn(false); } }
 const current = capabilities[active];
 const ActiveIcon = current.icon;
 return <main className="gi-landing">
  <div className="gi-rays-wrap"><SideRays rayColor1="#ff6b12" rayColor2="#ffbd78" speed={1.4} intensity={1.65} density={16} followMouse /></div>
  <div className="gi-noise" />
  <section className="gi-hero">
   <div className="gi-hero-copy">
    <div className="gi-kicker"><span className="gi-kicker-mark"><GitBranch size={13} /></span> INTENT-NATIVE DEVELOPMENT WORKSPACE <span className="gi-kicker-line" /></div>
    <h1>Stop navigating.<br /><span>Start intending.</span></h1>
    <p className="gi-hero-sub">Your GitHub workflow, expressed in outcomes. Describe what you want to accomplish. GitIntent plans the path, checks permissions and executes approved actions in the cloud.</p>
    <div className="gi-hero-actions">
     <button className="gi-github-button" onClick={() => void signIn()} disabled={signingIn}><Github size={19} />{signingIn ? "Connecting to GitHub" : "Continue with GitHub"}<ArrowRight size={16} /></button>
     <a className="gi-text-link" href="#how-it-works">Explore the workflow <ArrowDown size={14} /></a>
    </div>
    {error ? <p className="gi-auth-error" role="alert">{error}</p> : null}
    <div className="gi-trust-row"><span><ShieldCheck size={14} /> Permission-aware</span><span><LockKeyhole size={14} /> Approval-gated writes</span><span><Zap size={14} /> Cloud-native</span></div>
   </div>
   <div className="gi-hero-visual"><BranchPreview /><div className="gi-orbit gi-orbit-one" /><div className="gi-orbit gi-orbit-two" /></div>
   <div className="gi-scroll-hint"><span /> SCROLL TO EXPLORE</div>
  </section>
  <section className="gi-proof-strip" id="how-it-works"><span>FROM NATURAL LANGUAGE</span><ArrowRight size={15} /><span>TO EXECUTABLE PLANS</span><ArrowRight size={15} /><span>TO VERIFIED GITHUB STATE</span></section>
  <section className="gi-capabilities">
   <div className="gi-section-heading"><p className="gi-eyebrow">THE INTENT LOOP</p><h2>One objective.<br /><span>A complete workflow.</span></h2><p>GitIntent connects understanding, planning and execution into one permission-aware loop.</p></div>
   <div className="gi-feature-layout">
    <div className="gi-feature-tabs">{capabilities.map((item, index) => { const Icon = item.icon; return <button key={item.eyebrow} className={index === active ? "gi-feature-tab is-active" : "gi-feature-tab"} onClick={() => setActive(index)}><span className="gi-feature-icon"><Icon size={18} /></span><span><small>{item.eyebrow}</small><strong>{item.title}</strong></span><ChevronRight size={17} /></button>; })}</div>
    <div className="gi-feature-detail" key={current.eyebrow}><div className="gi-feature-detail-top"><span className="gi-eyebrow">{current.eyebrow}</span><ActiveIcon size={22} /></div><h3>{current.title}</h3><p>{current.description}</p><div className="gi-example-box"><span>EXAMPLE INTENT</span><p>{current.prompt}</p></div><div className="gi-step-list">{current.steps.map((step, index) => <div key={step}><span>{String(index + 1).padStart(2, "0")}</span>{step}</div>)}</div></div>
   </div>
  </section>
  <section className="gi-principles">
   <div><GitCommitHorizontal size={20} /><strong>Real application state</strong><span>Works against GitHub repositories and APIs—not a simulated chat response.</span></div>
   <div><ShieldCheck size={20} /><strong>Permission before action</strong><span>Validate access and require approval before supported mutations.</span></div>
   <div><GitMerge size={20} /><strong>Traceable outcomes</strong><span>Verify results and retain an auditable operation trail.</span></div>
  </section>
  <section className="gi-final-cta"><div className="gi-cta-glow" /><p className="gi-eyebrow">YOUR REPOSITORIES. YOUR INTENT.</p><h2>Make GitHub work<br /><span>at the speed of thought.</span></h2><button className="gi-github-button" onClick={() => void signIn()} disabled={signingIn}><Github size={19} />{signingIn ? "Connecting to GitHub" : "Get started with GitHub"}<ArrowRight size={16} /></button><p className="gi-cta-note">Sign in to GitIntent. Connect a GitHub App installation when you're ready to choose a repository.</p></section>
 </main>;
}
