import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays, buildTimeline, dayKm, daysBetween, directionsUrl, distanceKm, formatKm, isConsecutive, isDate, redate, sumCosts,
} from "./itinerary.ts";

const stop = (arrive_time: string | null, duration_min: number | null = null, lat?: number, lng?: number) => ({
  arrive_time, duration_min, poi_lat: lat ?? null, poi_lng: lng ?? null,
});
const booking = (type: string, start_date: string | null, start_time: string | null, end_date: string | null = null, end_time: string | null = null) => ({
  type, start_date, start_time, end_date, end_time,
});
const read = (entries: ReturnType<typeof buildTimeline>) =>
  entries.map((e) => (e.kind === "stop" ? `stop ${e.n}` : `${(e.booking as { type: string }).type} ${e.moment}`));

test("dates: real calendar days only", () => {
  assert.equal(isDate("2027-02-28"), true);
  assert.equal(isDate("2027-02-30"), false);
  assert.equal(isDate("12/09/2027"), false);
  assert.equal(isDate(null), false);
});

test("dates cross months, years and daylight saving without slipping", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-27", 2), "2027-03-29");
  assert.equal(daysBetween("2027-03-27", "2027-03-29"), 2);
});

test("moving a trip: consecutive days follow the new start", () => {
  assert.deepEqual(redate(["2027-01-14", "2027-01-15"], "2027-01-14", "2027-02-01"), ["2027-02-01", "2027-02-02"]);
  assert.deepEqual(redate([null, null], null, "2027-02-01"), ["2027-02-01", "2027-02-02"]);
});

test("moving a trip with a gap keeps the gap", () => {
  const gapped = ["2027-01-14", "2027-01-20"];
  assert.equal(isConsecutive(gapped), false);
  assert.deepEqual(redate(gapped, "2027-01-14", "2027-01-15"), ["2027-01-15", "2027-01-21"]);
});

test("an undated day does not hide a gap, nor make one", () => {
  const gapped = ["2027-01-14", null, "2027-01-20"];
  assert.equal(isConsecutive(gapped), false);
  assert.deepEqual(redate(gapped, "2027-01-14", "2027-01-15"), ["2027-01-15", null, "2027-01-21"]);
  assert.equal(isConsecutive(["2027-01-14", null, "2027-01-16"]), true);
  assert.equal(isConsecutive([null, "2027-01-15", "2027-01-16"]), true);
});

test("a booking sits between the stops around it; untimed ones open the day", () => {
  const day = "2027-01-14";
  const entries = buildTimeline(day, [stop("10:00"), stop("16:00")], [
    booking("stay", day, "15:00", "2027-01-16", "11:00"),
    booking("other", day, null),
    booking("flight", day, "07:30"),
    booking("train", "2027-01-15", "09:00"),
  ]);
  assert.deepEqual(read(entries), ["other start", "flight start", "stop 1", "stay start", "stop 2"]);
});

test("a stay checks out on its last day, and a day trip does not end twice", () => {
  const stay = booking("stay", "2027-01-14", "15:00", "2027-01-16", "11:00");
  assert.deepEqual(read(buildTimeline("2027-01-15", [], [stay])), []);
  assert.deepEqual(read(buildTimeline("2027-01-16", [stop("12:00")], [stay])), ["stay end", "stop 1"]);
  assert.deepEqual(read(buildTimeline("2027-01-14", [], [booking("car", "2027-01-14", "09:00", "2027-01-14", "18:00")])), ["car start"]);
});

test("stops keep the planner's order, and an overlap is flagged", () => {
  const entries = buildTimeline(null, [stop("09:00", 90), stop("10:00", 30), stop(null), stop("10:30")], []);
  assert.deepEqual(entries.map((e) => e.kind === "stop" && e.clash), [false, true, false, false]);
});

test("a short stop inside a long one does not end the long one", () => {
  const entries = buildTimeline(null, [stop("09:00", 180), stop("10:00", 30), stop("11:00", 30), stop("12:00")], []);
  assert.deepEqual(entries.map((e) => e.kind === "stop" && e.clash), [false, true, true, false]);
});

test("distance skips stops that are not on the map", () => {
  const entries = buildTimeline(null, [stop(null, null, 38.7139, -9.1394), stop(null), stop(null, null, 38.6916, -9.216)], []);
  const legs = entries.map((e) => (e.kind === "stop" ? e.legKm : null));
  assert.equal(legs[0], null);
  assert.equal(legs[1], null);
  assert.ok(legs[2]! > 6.5 && legs[2]! < 7.5, `Lisbon centre to Belém is about 7 km, got ${legs[2]}`);
  assert.equal(dayKm(entries), legs[2]);
});

test("distances read at the scale they are", () => {
  assert.equal(formatKm(0.004), "10 m");
  assert.equal(formatKm(0.347), "350 m");
  assert.equal(formatKm(1.24), "1.2 km");
  assert.equal(formatKm(312.4), "312 km");
  assert.ok(Math.abs(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 111.2) < 0.2);
});

test("the Google Maps route keeps both ends and at most nine places between", () => {
  const pts = Array.from({ length: 14 }, (_, i) => ({ lat: i, lng: i }));
  const url = new URL(directionsUrl(pts)!);
  assert.equal(url.searchParams.get("origin"), "0,0");
  assert.equal(url.searchParams.get("destination"), "13,13");
  assert.equal(url.searchParams.get("waypoints")!.split("|").length, 9);
  assert.equal(directionsUrl([]), null);
  assert.match(directionsUrl([{ lat: 1, lng: 2 }])!, /search\/\?api=1&query=1%2C2$/);
});

test("costs never add two currencies together", () => {
  assert.deepEqual(
    sumCosts([{ price: 140, currency: "EUR" }, { price: 8, currency: null }, { price: 90, currency: "usd" }, { price: null, currency: "EUR" }], "EUR"),
    [{ currency: "EUR", amount: 148 }, { currency: "USD", amount: 90 }],
  );
});
