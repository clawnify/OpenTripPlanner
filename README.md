<img src="readme-banner.png" alt="OpenTripPlanner preview" />

# OpenTripPlanner

[![Deploy with Clawnify](https://app.clawnify.com/deploy-button.svg)](https://app.clawnify.com/deploy?repo=clawnify/OpenTripPlanner)

Part of the [Clawnify v1 library](https://www.clawnify.com/v1/travel-itinerary-planner?utm_source=github&utm_medium=readme&utm_campaign=OpenTripPlanner): working internal apps you add to your workspace and adapt to your business.

Open-source **trip planner**: a day-by-day itinerary beside a map, with the flights, stays and tickets in it. A self-hosted alternative to Wanderlog, TripIt and Roadtrippers, for your own trips or the ones you plan for other people.

> Built on the [Clawnify](https://clawnify.com) template format. Deploy your own copy in minutes, customize freely, own the data.

## What it does

### The plan and the map, side by side
- Set the dates and the days appear. Move the start and every day moves with it
- **Drag stops** within a day or to another one; the route on the map follows
- Each stop has a time, a length and a note, edited where they stand
- The distance from one stop to the next, and a warning when one starts before the last ends
- One day at a time on the map, or the whole trip with a colour per day
- Open a day's route in Google Maps

### Places that look like places
- A place with a photo shows on the map as a **small print with a white border**, standing on its pin
- Photos come from your own upload, or from Wikipedia and Wikimedia Commons with the photographer credited
- Where prints would cover each other the map shows the ones that fit, and more as you zoom in

### Bookings where they belong
- Flights, trains, stays, cars, tickets and tables, each on the days it touches
- Confirmation numbers one click from copied
- What the trip costs so far, per currency

### A page for whoever is travelling
- One read-only link that opens on a phone, without an account
- Days, times, places and notes. Never confirmation numbers or prices
- Off until you turn it on, and gone for good when you turn it off

### Every place you saved
- One search for sights, restaurants and addresses, on the map and in the plan
- Filter the map by category, favorites, or what you have not visited yet
- Right-click the map to add the spot under the pointer

## For agents

An agent can plan a whole trip through the app's API: look up the places, fill the days, find the photos, and file a booking from its confirmation email. [`agent.md`](./agent.md) is its guide.

## Stack

- React 19, Vite and TypeScript
- Tailwind CSS v4 and shadcn/ui (Radix primitives)
- Leaflet for the map, dnd-kit for dragging
- Hono API with an OpenAPI description, SQLite, object storage for photos

## Where the data comes from

| What | Source | Sent to it |
|------|--------|------------|
| Map tiles | OpenStreetMap, or MapTiler with a key | The part of the map you look at |
| Place search | [Photon](https://photon.komoot.io), on OpenStreetMap data | What you type in a place search |
| Photos | Wikipedia and Wikimedia Commons | A place's name and coordinates |

All three are free, shared services without a guarantee. For heavy use, point the app at your own: the calls are in `src/server/place-search.ts` and `src/server/photos.ts`.

## Develop

```bash
pnpm install
pnpm dev          # the app on :5173, its API on :8787
pnpm test
pnpm typecheck
pnpm build
```

The first request into an empty database writes four categories, five Lisbon places with photos and a sample three-day trip (`src/server/seed.ts`), so it is usable on first boot.

## Configuration

| Env var | Required | Purpose |
|---------|----------|---------|
| `MAPTILER_KEY` | optional | Draws the map with MapTiler's `streets-v2` tiles instead of OpenStreetMap's. |

## Deploy

With the Clawnify CLI:

```bash
clawnify deploy
```

## Project layout

```
schema.sql            Tables
public/samples/       Photos for the sample trip, with their credits
src/
  shared/             Dates, distances, the day's timeline, which prints fit (with tests)
  server/
    index.ts          Places, categories, settings, search
    trips.ts          Trips, days, stops, bookings
    share.ts          The read-only page
    place-search.ts   Finding places
    photos.ts         Finding photos
    seed.ts           Sample data for an empty database
  client/
    components/
      trips/          The trips, one trip, its bookings and its map
      map/            The map page, pins and prints
      places/  categories/  settings/  ui/
```

<!-- clawnify:access:start -->
## Sign-in and access

On [Clawnify](https://clawnify.com), sign-in, access and roles are run by the platform, not written into this app: they are the code where one mistake exposes your data.

- **One sign-in for every app.** Your team signs in to Clawnify once. This app has no login page, password reset or user table of its own.
- **Private by default.** Only your workspace's members and agents can open it. Every other request is refused before it reaches the app's code. Owners can require two-factor sign-in.
- **People and roles.** Each request carries the verified person (`user(c)` from `@clawnify/app`), and `members(env)` (0.4.20 and later) lists the workspace with names, photos and roles. `hasRole(c, "admin")` keeps an action to admins on Team plans and above.
- **Public only where declared.** As shipped, `clawnify.json` opens these paths to anyone under `api.public_routes`: `/t/*` (GET). Everything else stays private.

Running this app outside Clawnify? There is no sign-in in the code, so put your own in front of it. [How access works](https://docs.clawnify.com/concepts/apps/#who-can-open-your-app)
<!-- clawnify:access:end -->

## License

MIT
