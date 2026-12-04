import { AppShell } from "./components/layout";
import { AuthGate } from "./features/auth/auth-gate";
import { AuthProvider } from "./features/auth/auth-provider";
import { GitHubAppCallback } from "./features/auth/github-app-callback";

export default function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <GitHubAppCallback />
        <AppShell />
      </AuthGate>
    </AuthProvider>
  );
}
