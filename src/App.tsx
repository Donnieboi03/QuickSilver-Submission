import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Web3Providers } from "@/components/wallet/Web3Providers";
import CommandCenter from "./pages/CommandCenter";
import AgentDetail from "./pages/AgentDetail";
import Wallet from "./pages/Wallet";
import Canvas from "./pages/Canvas";
import Seller from "./pages/Seller";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient();

function App() {
  return (
  <QueryClientProvider client={queryClient}>
    <Web3Providers>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/auth" element={<Auth />} />
              <Route
                path="/"
                element={<ProtectedRoute><AppShell><CommandCenter /></AppShell></ProtectedRoute>}
              />
              <Route
                path="/agent/:id"
                element={<ProtectedRoute><AppShell><AgentDetail /></AppShell></ProtectedRoute>}
              />
              <Route
                path="/wallet"
                element={<ProtectedRoute><AppShell><Wallet /></AppShell></ProtectedRoute>}
              />
              <Route
                path="/canvas"
                element={<ProtectedRoute><AppShell><Canvas /></AppShell></ProtectedRoute>}
              />
              <Route
                path="/seller"
                element={<ProtectedRoute><AppShell><Seller /></AppShell></ProtectedRoute>}
              />
              <Route
                path="/profile"
                element={<ProtectedRoute><AppShell><Profile /></AppShell></ProtectedRoute>}
              />
              <Route
                path="/settings"
                element={<ProtectedRoute><AppShell><Settings /></AppShell></ProtectedRoute>}
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </Web3Providers>
    </QueryClientProvider>
  );
}

export default App;
