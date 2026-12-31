import type { Cost } from "../shared/itinerary";

// ── Core entities ──────────────────────────────────────────────────

export interface Category {
  id: number;
  name: string;
  color: string;   // hex
  icon: string;    // lucide icon name
  created_at: string;
  // Joined
  poi_count?: number;
}

export interface Poi {
  id: number;
  name: string;
  category_id: number | null;
  lat: number;
  lng: number;
  address: string | null;
  price: number | null;
  currency: string | null;
  visited: number;   // 0 | 1
  favorite: number;  // 0 | 1
  rating: number | null;
  notes: string | null;
  image_url: string | null;
  link: string | null;
  /** Author and licence of a photo found on Wikimedia, and the page it is from. */
  image_credit: string | null;
  image_source: string | null;
  created_at: string;
  // Joined
  category_name?: string | null;
  category_color?: string | null;
  category_icon?: string | null;
}

export interface Trip {
  id: number;
  title: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  cover_url: string | null;
  notes: string | null;
  color: string;
  created_at: string;
  // Joined (list view)
  day_count?: number;
  stop_count?: number;
  booking_count?: number;
  route?: Array<[number, number]>;
  photos?: string[];
}

/** One trip with everything on it. */
export interface TripDetail extends Trip {
  days: TripDay[];
  bookings: Booking[];
  costs: Cost[];
  /** The read-only page's link, null while it is off. */
  share_url: string | null;
}

export interface Booking {
  id: number;
  trip_id: number;
  type: string;
  title: string;
  start_date: string | null;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  location: string | null;
  end_location: string | null;
  confirmation: string | null;
  price: number | null;
  currency: string | null;
  link: string | null;
  note: string | null;
}

export interface TripDay {
  id: number;
  trip_id: number;
  day_index: number;
  date: string | null;
  title: string | null;
  notes: string | null;
  stops: DayStop[];
}

export interface DayStop {
  id: number;
  day_id: number;
  poi_id: number | null;
  /** What happens there, for a stop that is no saved place. */
  title: string | null;
  sort_order: number;
  arrive_time: string | null;
  duration_min: number | null;
  note: string | null;
  // Joined
  poi_name: string | null;
  poi_lat: number | null;
  poi_lng: number | null;
  poi_address?: string | null;
  poi_link?: string | null;
  poi_image_url?: string | null;
  poi_price?: number | null;
  poi_currency?: string | null;
  poi_visited?: number | null;
  poi_favorite?: number | null;
  category_name?: string | null;
  category_color?: string | null;
  category_icon?: string | null;
}

export interface MapConfig {
  tileUrl: string;
  attribution: string;
  maptiler: boolean;
  defaultCenter: [number, number];
  defaultZoom: number;
}

/** A place found by name, not saved yet. */
export interface FoundPlace {
  name: string;
  address: string;
  display_name: string;
  lat: number;
  lng: number;
  /** The category icon that suits it, when one clearly does. */
  icon: string | null;
}

export interface Stats {
  trips: number;
  pois: number;
  visited: number;
  favorites: number;
}

// ── Input types for mutations ──────────────────────────────────────

export type NewCategory = { name: string; color?: string; icon?: string };

export type NewPoi = {
  name: string;
  category_id?: number | null;
  lat: number;
  lng: number;
  address?: string | null;
  price?: number | null;
  currency?: string | null;
  visited?: boolean;
  favorite?: boolean;
  rating?: number | null;
  notes?: string | null;
  image_url?: string | null;
  link?: string | null;
};

export type NewTrip = {
  title: string;
  destination?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  cover_url?: string | null;
  notes?: string | null;
  color?: string;
};

export type NewDay = { date?: string | null; title?: string | null; notes?: string | null };

export type NewBooking = Partial<Omit<Booking, "id" | "trip_id">>;

export type NewStop = {
  poi_id?: number | null;
  title?: string | null;
  arrive_time?: string | null;
  duration_min?: number | null;
  note?: string | null;
};
