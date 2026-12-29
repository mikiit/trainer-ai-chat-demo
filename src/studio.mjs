// The studio's data and the rules behind the chat's three tools. Northside is a made up studio.
// The page shows the same sessions and prices, so an answer can be checked against it (test/page.test.mjs).

export const TIME_ZONE = 'Europe/Belgrade';
export const DAYS_AHEAD = 14;

export const SESSIONS = [
  { id: 'intro', name: 'Intro session', minutes: 45, price: 0, people: 1, about: 'A talk about your goals and a light movement check. One per person.' },
  { id: 'personal', name: 'Personal training', minutes: 60, price: 35, people: 1, about: 'One trainer, one person, a plan made for you.' },
  { id: 'duo', name: 'Duo training', minutes: 60, price: 50, people: 2, about: 'For two people who train together. The price is for both.' },
  { id: 'pack', name: 'Pack of 10 personal sessions', minutes: 60, price: 300, people: 1, about: 'Ten personal sessions, valid for 90 days.' },
];

export const POLICIES = {
  currency: 'EUR',
  cancellation: 'Free up to 24 hours before the session. Later than that, the session is charged.',
  payment: 'Card or cash at the studio.',
  address: 'Demo Street 12, Belgrade (a made up address)',
};

// Start hours for each day of the week, Sunday first.
const HOURS = [
  [],
  [7, 8, 9, 17, 18, 19],
  [7, 8, 9, 12, 17, 18],
  [7, 8, 9, 17, 18, 19],
  [7, 8, 9, 12, 17, 18],
  [7, 8, 9, 16, 17],
  [9, 10, 11],
];

const PARTS = { morning: [0, 12], afternoon: [12, 17], evening: [17, 24] };

export class ToolInputError extends Error {}

/** The date and hour on the studio's clock, whatever clock the server runs on. */
export function studioClock(now) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

function addDays(date, days) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const weekdayName = (date) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

function isRealDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

/** The demo has no diary, so about 2 of 5 times are taken by a fixed rule. The same time always gets the same answer. */
export function isTaken(date, hour) {
  let sum = 0;
  for (const char of `${date}-${hour}`) {
    sum = (sum * 31 + char.charCodeAt(0)) % 1009;
  }
  return sum % 5 < 2;
}

function freeHours(date, clock) {
  return HOURS[weekdayOf(date)].filter((hour) => !isTaken(date, hour) && (date > clock.date || hour > clock.hour));
}

const timeOf = (hour) => `${String(hour).padStart(2, '0')}:00`;

function readDate(value, clock) {
  const last = addDays(clock.date, DAYS_AHEAD);
  let valid = false;
  try {
    valid = typeof value === 'string' && isRealDate(value);
  } catch {
    // A day that no calendar holds, such as 2027-13-01.
  }
  if (!valid) {
    throw new ToolInputError('Give the date as YYYY-MM-DD.');
  }
  if (value < clock.date || value > last) {
    throw new ToolInputError(`The studio takes bookings from ${clock.date} to ${last}.`);
  }
  return value;
}

export function listSessions() {
  return { sessions: SESSIONS, ...POLICIES };
}

export function findFreeTimes({ from, days = 7, part_of_day: part } = {}, now = new Date()) {
  const clock = studioClock(now);
  const start = from === undefined ? clock.date : readDate(from, clock);
  if (!Number.isInteger(days) || days < 1 || days > DAYS_AHEAD) {
    throw new ToolInputError(`days is a whole number from 1 to ${DAYS_AHEAD}.`);
  }
  if (part !== undefined && !Object.hasOwn(PARTS, part)) {
    throw new ToolInputError(`part_of_day is one of ${Object.keys(PARTS).join(', ')}.`);
  }
  const [first, end] = part ? PARTS[part] : [0, 24];
  const last = addDays(clock.date, DAYS_AHEAD);
  const free = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDays(start, offset);
    if (date > last) {
      break;
    }
    const times = freeHours(date, clock).filter((hour) => hour >= first && hour < end).map(timeOf);
    if (times.length > 0) {
      free.push({ date, weekday: weekdayName(date), times });
    }
  }
  return { today: clock.date, time_zone: TIME_ZONE, bookable_until: last, free };
}

/** Checks a request the way a real diary would. It stores nothing, and asks for no name, email or phone. */
export function requestBooking({ session, date, time } = {}, now = new Date()) {
  const chosen = SESSIONS.find(({ id }) => id === session);
  if (!chosen) {
    throw new ToolInputError(`session is one of ${SESSIONS.map(({ id }) => id).join(', ')}.`);
  }
  const clock = studioClock(now);
  const day = readDate(date, clock);
  const free = freeHours(day, clock).map(timeOf);
  if (!free.includes(time)) {
    throw new ToolInputError(
      free.length > 0 ? `${time} on ${day} is not free. Free that day: ${free.join(', ')}.` : `Nothing is free on ${day}.`,
    );
  }
  return {
    status: 'demo',
    note: 'This is a demo studio. The time was checked, and no booking was stored.',
    session: chosen.name, date: day, weekday: weekdayName(day), time, minutes: chosen.minutes, price: chosen.price, currency: POLICIES.currency,
  };
}
