import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/_core/hooks/useAuth";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import { useEffect, useRef } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { shouldTrack, trackPageView } from "./lib/metaPixel";
import { ThemeProvider } from "./contexts/ThemeContext";
import { SiteConfigProvider } from "./contexts/SiteConfigContext";
import Home from "./pages/Home";
import Section from "./pages/Section";
import Article from "./pages/Article";
import Archive from "./pages/Archive";
import Contact from "./pages/Contact";
import EditorialPrinciples from "./pages/EditorialPrinciples";
import Overview from "./pages/admin/Overview";
import ReviewQueue from "./pages/admin/ReviewQueue";
import ArticleList from "./pages/admin/ArticleList";
import ArticleEditor from "./pages/admin/ArticleEditor";
import CreateNews from "./pages/admin/CreateNews";
import Automation from "./pages/admin/Automation";
import Social from "./pages/admin/Social";
import Subscribers from "./pages/admin/Subscribers";
import Messages from "./pages/admin/Messages";
import Settings from "./pages/admin/Settings";
import AssignedNotes from "./pages/editor/AssignedNotes";
import EditorArticle from "./pages/editor/EditorArticle";

function DashboardHome() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user?.role === "editor" ? <AssignedNotes /> : <Overview />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/seccion/:slug" component={Section} />
      <Route path="/noticia/:slug" component={Article} />
      <Route path="/archivo" component={Archive} />
      <Route path="/contacto" component={Contact} />
      <Route path="/principios-editoriales" component={EditorialPrinciples} />
      <Route path="/dashboard" component={DashboardHome} />
      <Route path="/dashboard/mis-notas/:id" component={EditorArticle} />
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
            <Toaster />
            <Router />
          </SiteConfigProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
