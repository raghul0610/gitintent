import { AppShell } from "./components/layout";
import { AuthGate } from "./features/auth/auth-gate";
import { AuthProvider } from "./features/auth/auth-provider";

export default function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <AppShell />
      </AuthGate>
    </AuthProvider>
  );
}
