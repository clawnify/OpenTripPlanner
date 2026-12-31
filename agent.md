# OpenTripPlanner operating guide

## Division of labour

You do the thinking: what is worth seeing, in what order, at what pace, and what
a confirmation email says. The app does the facts: coordinates, addresses,
photos, dates, distances and totals.

- Never write coordinates or an address from memory. Look every place up with
  `GET /api/geocode` and save what it returns.
- Never go looking for a photo on the web. `POST /api/pois/{id}/photo` finds a
  free one of that exact place and records who took it.
- Never add up distances or costs yourself. Read them back from the app.
- Never invent a confirmation number, a time or a price. Leave the field out.
- Opening hours, prices and closures are yours to check on the place's own
  website. Say in the stop's note when you could not.

## Planning a trip

1. **Settle the brief**: where, first and last day, who is coming, pace, must-sees.
2. **Create the trip with its dates**: `POST /api/trips`. It comes back with one
   day per date already made. Do not add those days again. A trip without dates
   starts empty: `POST /api/trips/{id}/days` adds a day at a time.
3. **Find each place**: `GET /api/geocode?q=Time Out Market, Lisbon`, with
   `lat` and `lng` of the city to rank nearby results first. Check that the name and the
   address are the place you mean, not only that something came back.
4. **Save it**: `POST /api/pois` with that name, address, `lat`, `lng`, a
   `category_id` from `GET /api/categories`, and its price, link and notes if you
   know them. Search `GET /api/pois?search=` first: the user may have saved it already.
5. **Give it a photo**: `POST /api/pois/{id}/photo`, one place after another,
   never several at once. The map shows a place with a photo as a small print, so
   do this for the sights, viewpoints and streets worth looking at. A `404` means
   there is no free photo of it: move on.
6. **Fill the days**: `POST /api/days/{id}/stops` in visiting order, with
   `arrive_time` and `duration_min`. Something with no place on the map, such as
   "Free afternoon", takes a `title` and no `poi_id`. Name each day with
   `PATCH /api/days/{id}` (`title`: "Old town and the river").
7. **Read it back**: `GET /api/trips/{id}`. Two stops far apart in the middle of a
   day, or one that starts before the last one ends, is a plan to fix. Move stops
   with `POST /api/days/{id}/reorder`; an id from another day of the trip moves here.
8. **Hand it over** with the link to `/trips/{id}`.

## Filing a booking

The user pastes or forwards a confirmation. Find the trip it falls in by its
dates, then `POST /api/trips/{id}/bookings` with the `type`, a short `title`
("KL 1693 to Lisbon"), the start and end date and time as printed (local to each
place), `location` and `end_location`, `confirmation`, `price` and `currency`.
A return flight is two bookings. A booking shows on its days by itself, so do not
add a stop for it. Read the dates back to the user before anything depends on them.

## Sharing

`POST /api/trips/{id}/share` returns `share_url`, a read-only page anyone with the
link can open without an account. It shows days, times, places and notes, and never
confirmation numbers or prices. Only create one when the user asks to share, and
check the notes first for anything private. `DELETE` ends that link for good.

## Pages

- `/`: every trip, upcoming first. A good screenshot of the whole.
- `/trips/{id}`: one trip, its plan beside its map. The best screenshot.
- `/map`: every saved place, photos as prints.
- `/places`: the same places as a table.
- `/categories`, `/settings`: setup.
- Add `?agent` when driving the browser: controls that wait for a pointer are always shown.

## Reading failures

- `409` on a trip's dates: the new dates leave out a day that has a plan. The message
  names it. Ask the user, then move its stops or delete the day. Do not delete to make
  the dates fit.
- `502` from geocode or photo: the service behind it is busy. Wait a minute, then try
  once more. It does not mean the place does not exist.
- `400`: a field is wrong; the message says which. Dates are `YYYY-MM-DD`, times `HH:MM`
  in 24 hours.
- Deleting a trip takes its days, stops and bookings with it and cannot be undone. Name
  the trip and get a yes first. Deleting a day moves the later days one day earlier.

Read `/llms.txt` for every route and `/api/openapi.json` for exact shapes. Lists come in
pages: `page` and `limit`, with `total` in the answer.
