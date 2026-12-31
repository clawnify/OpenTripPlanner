/**
 * Sample data for a fresh database.
 *
 * These rows used to live at the bottom of schema.sql. Clawnify applies that
 * file as DDL only — a single INSERT fails the whole deploy — so the data
 * moved here and is written by ensureSeeded() in index.ts.
 *
 * The photos come from Wikimedia Commons, cropped; see public/samples/CREDITS.md.
 */

export const DEFAULT_SETTINGS: ReadonlyArray<readonly [key: string, value: string]> = [
  ["default_center_lat", "38.7223"],
  ["default_center_lng", "-9.1393"],
  ["default_zoom", "12"],
  ["currency", "USD"],
  ["home_title", "My Trips"],
];

export interface SeedCategory {
  name: string;
  color: string;
  icon: string;
}

// Sights, nature, nightlife — all things to do — collapse into one "Activities".
export const SEED_CATEGORIES: readonly SeedCategory[] = [
  { name: "Food", color: "#EA580C", icon: "utensils" },
  { name: "Activities", color: "#FFFFFF", icon: "camera" },
  { name: "Hotel", color: "#7C3AED", icon: "bed-double" },
  { name: "Shopping", color: "#CD34B0", icon: "shopping-bag" },
];

export interface SeedPoi {
  name: string;
  category: string;
  lat: number;
  lng: number;
  address: string;
  price: number | null;
  currency: string;
  visited: number;
  favorite: number;
  rating: number;
  /** An SVG in public/, so a new planner opens with photos before it fetches any. A .jpg would not be installed. */
  image: string;
  credit: string;
  source: string;
}

export const SEED_POIS: readonly SeedPoi[] = [
  { name: "Belém Tower", category: "Activities", lat: 38.6916, lng: -9.2160, address: "Av. Brasília, Lisbon", price: 8, currency: "EUR", visited: 0, favorite: 1, rating: 5,
    image: "/samples/belem-tower.svg", credit: "Szilas, CC0", source: "https://commons.wikimedia.org/wiki/File:Torre_de_Bel%C3%A9m_2006-01-03_Lisbon_01.jpg" },
  { name: "Time Out Market", category: "Food", lat: 38.7077, lng: -9.1459, address: "Av. 24 de Julho 49, Lisbon", price: null, currency: "EUR", visited: 0, favorite: 1, rating: 5,
    image: "/samples/time-out-market.svg", credit: "Ji Soo Song, CC BY 2.0", source: "https://commons.wikimedia.org/wiki/File:Lisbon_Time_Out_Market_(48679798813).jpg" },
  { name: "Jerónimos Monastery", category: "Activities", lat: 38.6979, lng: -9.2065, address: "Praça do Império, Lisbon", price: 10, currency: "EUR", visited: 0, favorite: 0, rating: 5,
    image: "/samples/jeronimos-monastery.svg", credit: "Jakub Hałun, CC BY 4.0", source: "https://commons.wikimedia.org/wiki/File:Jer%C3%B3nimos_Monastery_in_Bel%C3%A9m,_Lisbon,_20250604_1343_9263.jpg" },
  { name: "Alfama", category: "Activities", lat: 38.7128, lng: -9.1287, address: "Alfama, Lisbon", price: null, currency: "EUR", visited: 0, favorite: 1, rating: 4,
    image: "/samples/alfama.svg", credit: "Jakub Hałun, CC BY 4.0", source: "https://commons.wikimedia.org/wiki/File:View_from_Miradouro_de_Santa_Luzia,_Lisbon,_20250606_1956_0415.jpg" },
  { name: "LX Factory", category: "Shopping", lat: 38.7016, lng: -9.1786, address: "R. Rodrigues de Faria 103, Lisbon", price: null, currency: "EUR", visited: 0, favorite: 0, rating: 4,
    image: "/samples/lx-factory.svg", credit: "Bex Walton, CC BY 2.0", source: "https://commons.wikimedia.org/wiki/File:LX_Factory_(22342591986).jpg" },
];

export const SEED_TRIP = {
  title: "3 Days in Lisbon",
  destination: "Lisbon, Portugal",
  notes: "A first taste of Lisbon: sights, seafood and sunset viewpoints.",
  color: "amber",
} as const;

export interface SeedDay {
  day_index: number;
  title: string;
}

export const SEED_DAYS: readonly SeedDay[] = [
  { day_index: 1, title: "Belém & the river" },
  { day_index: 2, title: "Old town & Alfama" },
  { day_index: 3, title: "Markets & departure" },
];

export interface SeedStop {
  day_index: number;
  poi: string;
  sort_order: number;
  arrive_time: string;
  duration_min: number;
}

export const SEED_STOPS: readonly SeedStop[] = [
  { day_index: 1, poi: "Belém Tower", sort_order: 0, arrive_time: "09:30", duration_min: 90 },
  { day_index: 1, poi: "Jerónimos Monastery", sort_order: 1, arrive_time: "11:30", duration_min: 75 },
  { day_index: 2, poi: "Alfama", sort_order: 0, arrive_time: "10:00", duration_min: 120 },
  { day_index: 3, poi: "Time Out Market", sort_order: 0, arrive_time: "12:30", duration_min: 90 },
];

export interface SeedBooking {
  type: string;
  title: string;
  /** Which day of the trip it starts and ends on, from 1. */
  start_day: number;
  start_time: string;
  end_day: number;
  end_time: string;
  location: string;
  end_location: string | null;
  confirmation: string;
  price: number;
  currency: string;
}

export const SEED_BOOKINGS: readonly SeedBooking[] = [
  { type: "stay", title: "Guesthouse in Baixa (sample)", start_day: 1, start_time: "15:00", end_day: 3, end_time: "11:00", location: "Baixa, Lisbon", end_location: null, confirmation: "SAMPLE-1", price: 240, currency: "EUR" },
  { type: "train", title: "Train to Porto (sample)", start_day: 3, start_time: "16:30", end_day: 3, end_time: "19:40", location: "Lisboa Santa Apolónia", end_location: "Porto Campanhã", confirmation: "SAMPLE-2", price: 32, currency: "EUR" },
];
