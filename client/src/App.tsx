import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Loader2 } from "lucide-react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const Studio = lazy(() => import("./pages/Studio"));
const Race = lazy(() => import("./pages/Race"));
const Join = lazy(() => import("./pages/Join"));
const Room = lazy(() => import("./pages/Room"));

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center gap-3 bg-paper">
      <Loader2 className="h-6 w-6 animate-spin text-cobalt" />
      <span className="font-display text-lg font-bold">Stacking the page…</span>
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/studio/:id" component={Studio} />
        <Route path="/race/:id" component={Race} />
        <Route path="/j/:code" component={Join} />
        <Route path="/room/:code" component={Room} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="top-center" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
