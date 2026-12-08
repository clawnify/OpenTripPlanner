import { AppNav, type AppNavItem } from "@clawnify/app/client";
import type { Route } from "@/hooks/use-router";

interface NavItem extends AppNavItem {
  match: (r: Route) => boolean;
}

const sections: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Plan",
    items: [
      { id: "home", label: "Map", href: "/", home: true, match: () => false },
      { id: "map", label: "Map", href: "/map", icon: "map", match: (r) => r.name === "map" },
      { id: "trips", label: "Trips", href: "/trips", icon: "calendar-days", match: (r) => r.name === "trips" || r.name === "trip" },
      { id: "places", label: "Places", href: "/places", icon: "star", match: (r) => r.name === "places" },
    ],
  },
  {
    heading: "Manage",
    items: [
      { id: "categories", label: "Categories", href: "/categories", icon: "tag", match: (r) => r.name === "categories" },
      { id: "settings", label: "Settings", href: "/settings", icon: "settings", match: (r) => r.name === "settings" },
    ],
  },
];

export function Sidebar({
  route,
  navigate,
}: {
  route: Route;
  navigate: (to: string) => void;
}) {
  const active = sections.flatMap((s) => s.items).find((item) => item.match(route))?.id;
  // One <AppNav>: inside Clawnify the dashboard draws this navigation, and
  // anywhere else the SDK draws it as the planner's own sidebar (a strip on
  // phones). The map is the home screen: the app's name opens it, and it keeps
  // its own row as well.
  return (
    <AppNav
      title="Trip Planner"
      icon="map"
      active={active}
      groups={sections.map((section, i) => ({
        // The host already names the app, so the first group stays unlabelled.
        label: i === 0 ? undefined : section.heading,
        items: section.items.map(({ match: _match, ...item }) => item),
      }))}
      onNavigate={(item) => item.href && navigate(item.href)}
    />
  );
}
