import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { AppFooter, AppHeader, ModeBanner } from "./components/AppShell";
import { AttendantPage } from "./features/attendant/AttendantPage";
import { BoardPage } from "./features/board/BoardPage";
import { DriverPage } from "./features/driver/DriverPage";
import { EvidencePage } from "./features/evidence/EvidencePage";
import { ParentPage } from "./features/parent/ParentPage";
import { queryClient } from "./lib/queries";

function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-xl font-bold">Page not found</h1>
      <Link to="/" className="mt-2 inline-block underline">
        Back to the board
      </Link>
    </main>
  );
}

export function AppRoutes() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <ModeBanner />
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<BoardPage />} />
          <Route path="/attendant" element={<AttendantPage />} />
          <Route path="/driver" element={<DriverPage />} />
          <Route path="/parent" element={<ParentPage />} />
          <Route path="/parent/:busNumber" element={<ParentPage />} />
          <Route path="/evidence" element={<EvidencePage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      <AppFooter />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
