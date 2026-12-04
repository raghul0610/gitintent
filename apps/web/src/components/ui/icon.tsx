import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Code2,
  Copy,
  FileDiff,
  FolderGit2,
  GitBranch,
  GitCommit,
  GitMerge,
  History,
  Info,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Tag,
  Undo2,
  Redo2,
  Workflow,
  X,
  type LucideIcon
} from "lucide-react";

export const ICONS = {
  alert: AlertCircle,
  archive: Archive,
  assistant: Bot,
  branch: GitBranch,
  check: Check,
  chevronDown: ChevronDown,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  clock: Clock3,
  code: Code2,
  copy: Copy,
  delete: Trash2,
  error: AlertCircle,
  expand: Maximize2,
  fileDiff: FileDiff,
  folder: FolderGit2,
  help: CircleHelp,
  history: History,
  info: Info,
  merge: GitMerge,
  minimize: Minimize2,
  more: MoreHorizontal,
  plus: Plus,
  pull: ArrowDownToLine,
  push: ArrowUpFromLine,
  redo: Redo2,
  refresh: RefreshCw,
  search: Search,
  send: Send,
  settings: Settings,
  shield: ShieldCheck,
  sparkles: Sparkles,
  success: CheckCircle2,
  tag: Tag,
  undo: Undo2,
  warning: AlertTriangle,
  workflow: Workflow,
  close: X,
  commit: GitCommit
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: "sm" | "md" | "lg";
  className?: string;
  strokeWidth?: number;
}

const iconSizes = { sm: 14, md: 16, lg: 20 } as const;

export function Icon({ name, size = "md", className, strokeWidth = 1.8 }: IconProps) {
  const Component = ICONS[name];

  if (!Component) {
    console.error("[GitIntent] Invalid icon configuration:", {
      requestedName: name,
      availableNames: Object.keys(ICONS),
      resolvedComponent: Component
    });

    // Keep the surrounding UI usable while the invalid icon is diagnosed.
    return <AlertCircle size={iconSizes[size]} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
  }

  return <Component size={iconSizes[size]} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
