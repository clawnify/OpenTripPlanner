import { useEffect, useMemo } from "react";
import { useChatCommands } from "@clawnify/app/client";
import { useAppState } from "./hooks/use-app-state";
import { useRouter } from "./hooks/use-router";
import { AppContext } from "./context";
import { Sidebar } from "./components/sidebar";
import { ErrorBanner } from "./components/error-banner";
import { MapPage } from "./components/map/map-page";
import { TripsList } from "./components/trips/trips-list";
import { TripPage } from "./components/trips/trip-page";
import { PlacesPage } from "./components/places/places-page";
import { CategoriesPage } from "./components/categories/categories-page";
import { SettingsPage } from "./components/settings/settings-page";
import { Button } from "./components/ui/button";
import { PageSkeleton } from "./components/ui/skeleton";
import { TooltipProvider } from "./components/ui/tooltip";

export function App() {
  const state = useAppState();
  const { route, navigate } = useRouter();

  useChatCommands([
    { id: "plan-trip", label: "Plan a trip", prompt: "Plan a trip for me, day by day, with real places on the map. Where, when and what we like:" },
    { id: "add-booking", label: "Add a booking", prompt: "Add this booking to its trip. Here is the confirmation:" },
    { id: "check-trip", label: "Check a trip for problems", prompt: "Check my next trip: stops too close together in time, places closed that day, and long detours. List what you would change before changing it." },
  ]);

  // Agent dual-mode: ?agent or ?mode=agent flips data-agent on <html>.
  const isAgent = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.has("agent") || params.get("mode") === "agent";
  }, []);
  useEffect(() => {
    if (isAgent) document.documentElement.setAttribute("data-agent", "");
  }, [isAgent]);

  return (
    <AppContext.Provider value={state}>
      <TooltipProvider delayDuration={300}>
      {/* A row from 768px; on a phone the navigation is a strip above the page. */}
      <div className="flex h-dvh min-h-0 flex-col overflow-hidden md:flex-row">
        <Sidebar route={route} navigate={navigate} />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {state.loading ? (
            <PageSkeleton />
          ) : (
            <>
              {route.name === "map" && <MapPage />}
              {route.name === "trips" && <TripsList navigate={navigate} />}
              {route.name === "trip" && <TripPage key={route.id} id={route.id} navigate={navigate} />}
              {route.name === "places" && <PlacesPage />}
              {route.name === "categories" && <CategoriesPage />}
              {route.name === "settings" && <SettingsPage />}
              {route.name === "not-found" && (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-12 text-center">
                  <h1 className="text-[0.9375rem] font-semibold">Not found</h1>
                  <p className="text-sm text-muted-foreground">That page doesn't exist.</p>
                  <Button variant="outline" onClick={() => navigate("/")}>Go to your trips</Button>
                </div>
              )}
            </>
          )}
        </main>
        <ErrorBanner />
      </div>
      </TooltipProvider>
    </AppContext.Provider>
  );
}
