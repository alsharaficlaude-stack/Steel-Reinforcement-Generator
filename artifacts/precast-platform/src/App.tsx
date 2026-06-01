import { AppLayout } from "@/components/layout/app-layout";
import Dashboard from "@/pages/dashboard";
import ProjectsList from "@/pages/projects/index";
import ProjectNew from "@/pages/projects/new";
import ProjectDetail from "@/pages/projects/detail";
import ElementsLibrary from "@/pages/elements/index";
import ElementNew from "@/pages/elements/new";
import ElementEdit from "@/pages/elements/edit";
import ElementDetail from "@/pages/elements/detail";
import TransportList from "@/pages/transport/index";
import TransportNew from "@/pages/transport/new";
import TransportViewer from "@/pages/transport/viewer";
import DrawingRecognition from "@/pages/drawing-recognition/index";
import Settings from "@/pages/settings/index";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect } from "react";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);
  return <>{children}</>;
}

function Router() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/projects" component={ProjectsList} />
        <Route path="/projects/new" component={ProjectNew} />
        <Route path="/projects/:projectId" component={ProjectDetail} />
        <Route path="/projects/:projectId/elements/new" component={ElementNew} />
        <Route path="/elements" component={ElementsLibrary} />
        <Route path="/elements/:elementId/edit" component={ElementEdit} />
        <Route path="/elements/:elementId" component={ElementDetail} />
        <Route path="/transport" component={TransportList} />
        <Route path="/transport/new" component={TransportNew} />
        <Route path="/transport/:planId" component={TransportViewer} />
        <Route path="/drawing-recognition" component={DrawingRecognition} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
