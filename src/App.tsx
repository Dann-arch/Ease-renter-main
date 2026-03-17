import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppLayout from "@/components/AppLayout";
import LandingPage from "@/pages/LandingPage";
import Dashboard from "@/pages/Dashboard";

import Properties from "@/pages/Properties";
import Tenants from "@/pages/Tenants";
import Payments from "@/pages/Payments";
import Maintenance from "@/pages/Maintenance";
import Units from "@/pages/Units";
import Owners from "@/pages/Owners";
import Agents from "@/pages/Agents";
import Reports from "@/pages/Reports";
import Accounts from "@/pages/Accounts";
import Login from "@/pages/Login";
import Signup from "@/pages/Signup";
import Install from "@/pages/Install";
import NotFound from "@/pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <ThemeProvider>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/dashboard" element={<ProtectedRoute><AppLayout><Dashboard /></AppLayout></ProtectedRoute>} />
            
            <Route path="/properties" element={<ProtectedRoute><AppLayout><Properties /></AppLayout></ProtectedRoute>} />
            <Route path="/units" element={<ProtectedRoute><AppLayout><Units /></AppLayout></ProtectedRoute>} />
            <Route path="/owners" element={<ProtectedRoute allowedRoles={["super_admin", "property_manager"]}><AppLayout><Owners /></AppLayout></ProtectedRoute>} />
            <Route path="/agents" element={<ProtectedRoute allowedRoles={["super_admin", "property_manager"]}><AppLayout><Agents /></AppLayout></ProtectedRoute>} />
            <Route path="/tenants" element={<ProtectedRoute allowedRoles={["super_admin", "property_manager", "property_owner"]}><AppLayout><Tenants /></AppLayout></ProtectedRoute>} />
            <Route path="/payments" element={<ProtectedRoute allowedRoles={["super_admin", "property_manager", "property_owner"]}><AppLayout><Payments /></AppLayout></ProtectedRoute>} />
            <Route path="/maintenance" element={<ProtectedRoute><AppLayout><Maintenance /></AppLayout></ProtectedRoute>} />
            <Route path="/reports" element={<ProtectedRoute allowedRoles={["super_admin", "property_manager"]}><AppLayout><Reports /></AppLayout></ProtectedRoute>} />
            <Route path="/accounts" element={<ProtectedRoute allowedRoles={["super_admin"]}><AppLayout><Accounts /></AppLayout></ProtectedRoute>} />
            <Route path="/install" element={<Install />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ThemeProvider>
);

export default App;
