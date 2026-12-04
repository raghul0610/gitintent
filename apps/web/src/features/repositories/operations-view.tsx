import { Surface } from "../../components/ui";

interface OperationsViewProps {
  path: string;
  token: string;
  onActionComplete: (summary: string, status?: "success" | "error") => Promise<void>;
  onRefresh?: () => void;
}

/** Local Git operations are intentionally unavailable in the cloud-only product. */
export function OperationsView(props: OperationsViewProps) {
  void props;
  return (
    <Surface className="p-5">
      <h2 className="text-sm font-semibold">Cloud-only workspace</h2>
      <p className="mt-2 text-xs leading-5 text-ink-secondary">
        Local filesystem, staging, stash and remote operations are not available here.
        Use the GitHub workspace for repository and collaboration operations.
      </p>
    </Surface>
  );
}
