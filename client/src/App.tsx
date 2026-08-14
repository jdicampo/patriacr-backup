import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { shouldTrack, trackPageView } from "./lib/metaPixel";
import { ThemeProvider } from "./contexts/ThemeContext";
import { SiteConfigProvider } from "./contexts/SiteConfigContext";
import Home from "./pages/Home";
const Section = lazy(() => import("./pages/Section"));
const Article = lazy(() => import("./pages/Article"));
const Archive = lazy(() => import("./pages/Archive"));
const Contact = lazy(() => import("./pages/Contact"));
const EditorialPrinciples = lazy(() => import("./pages/EditorialPrinciples"));

const Overview = lazy(() => import("./pages/admin/Overview"));
const ReviewQueue = lazy(() => import("./pages/admin/ReviewQueue"));
const ArticleList = lazy(() => import("./pages/admin/ArticleList"));
const ArticleEditor = lazy(() => import("./pages/admin/ArticleEditor"));
const CreateNews = lazy(() => import("./pages/admin/CreateNews"));
const Automation = lazy(() => import("./pages/admin/Automation"));
const Social = lazy(() => import("./pages/admin/Social"));
const Subscribers = lazy(() => import("./pages/admin/Subscribers"));
const Messages = lazy(() => import("./pages/admin/Messages"));
const Settings = lazy(() => import("./pages/admin/Settings"));
const Toaster = lazy(() => import("@/components/ui/sonner").then(module => ({ default: module.Toaster })));

function RouteLoading() {
  return <div className="min-h-screen bg-background" aria-busy="true" />;
}

function DeferredToaster() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const activate = () => setReady(true);
    const timeout = window.setTimeout(activate, 60_000);
    window.addEventListener("pointerdown", activate, { once: true, passive: true });
    window.addEventListener("keydown", activate, { once: true });
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
    };
  }, []);

  return ready ? <Suspense fallback={null}><Toaster /></Suspense> : null;
}

function Router() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/seccion/:slug" component={Section} />
        <Route path="/noticia/:slug" component={Article} />
        <Route path="/archivo" component={Archive} />
        <Route path="/contacto" component={Contact} />
        <Route path="/principios-editoriales" component={EditorialPrinciples} />
        <Route path="/dashboard" component={Overview} />
        <Route path="/dashboard/revision" component={ReviewQueue} />
        <Route path="/dashboard/noticias" component={ArticleList} />
        <Route path="/dashboard/noticias/nueva" component={ArticleEditor} />
        <Route path="/dashboard/noticias/:id" component={ArticleEditor} />
        <Route path="/crearnoticia" component={CreateNews} />
        <Route path="/dashboard/crearnoticia" component={CreateNews} />
        <Route path="/dashboard/automatizacion" component={Automation} />
        <Route path="/dashboard/redes" component={Social} />
        <Route path="/dashboard/suscriptores" component={Subscribers} />
        <Route path="/dashboard/mensajes" component={Messages} />
        <Route path="/dashboard/configuracion" component={Settings} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  // Route changes never reload the document, so without this the Meta Pixel would
  // only ever see the landing hit and every article read would go uncounted.
  const [location] = useLocation();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (shouldTrack(location, previous.current)) trackPageView(location);
    previous.current = location;
  }, [location]);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <SiteConfigProvider>
            <DeferredToaster />
            <Router />
          </SiteConfigProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
