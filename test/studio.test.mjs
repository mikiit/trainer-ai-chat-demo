import assert from 'node:assert/strict';
import test from 'node:test';
import { ToolInputError, findFreeTimes, isTaken, listSessions, requestBooking, studioClock } from '../src/studio.mjs';

const NOW = new Date('2027-01-04T09:30:00Z'); // Monday 10:30 in Belgrade
const firstFree = () => { const [day] = findFreeTimes({ from: '2027-01-05' }, NOW).free; return { date: day.date, time: day.times[0] }; };

test('the clock is the studio clock, also across midnight', () => {
  assert.deepEqual(studioClock(new Date('2027-01-04T23:30:00Z')), { date: '2027-01-05', hour: 0 });
  assert.deepEqual(studioClock(new Date('2027-07-01T22:10:00Z')), { date: '2027-07-02', hour: 0 });
});

test('today offers only times that have not started', () => {
  const today = findFreeTimes({ days: 1 }, NOW).free[0];
  for (const time of today?.times ?? []) assert.ok(Number(time.slice(0, 2)) > 10);
});

test('Sunday is closed and no taken time is offered', () => {
  const { free } = findFreeTimes({ days: 14 }, NOW);
  assert.ok(free.length > 5);
  for (const { date, weekday, times } of free) {
    assert.notEqual(weekday, 'Sunday');
    for (const time of times) assert.equal(isTaken(date, Number(time.slice(0, 2))), false);
  }
});

test('part_of_day narrows the times', () => {
  for (const { times } of findFreeTimes({ days: 14, part_of_day: 'evening' }, NOW).free) {
    for (const time of times) assert.ok(time >= '17:00');
  }
});

test('the search stops at the last bookable day', () => {
  const { free, bookable_until: last } = findFreeTimes({ from: '2027-01-16', days: 14 }, NOW);
  assert.equal(last, '2027-01-18');
  assert.ok(free.every(({ date }) => date <= last));
});

for (const input of [{ from: '2027-01-03' }, { from: '2027-02-30' }, { from: '2027-13-01' }, { from: 'tomorrow' }, { from: '2027-03-01' }, { days: 0 }, { days: 15 }, { days: '3' }, { part_of_day: 'night' }]) {
  test(`find_free_times refuses ${JSON.stringify(input)}`, () => assert.throws(() => findFreeTimes(input, NOW), ToolInputError));
}

test('a free time can be requested and nothing is claimed as stored', () => {
  const booking = requestBooking({ session: 'duo', ...firstFree() }, NOW);
  assert.equal(booking.status, 'demo');
  assert.equal(booking.price, 50);
});

test('a time that is not free is refused, with the free ones', () => {
  assert.throws(() => requestBooking({ session: 'personal', date: firstFree().date, time: '03:00' }, NOW), /Free that day/);
  assert.throws(() => requestBooking({ session: 'personal', date: '2027-01-10', time: '09:00' }, NOW), /Nothing is free/);
  assert.throws(() => requestBooking({ session: 'yoga', ...firstFree() }, NOW), /session is one of/);
});

test('the list gives the prices and the cancellation rule', () => {
  const list = listSessions();
  assert.equal(list.sessions.length, 4);
  assert.match(list.cancellation, /24 hours/);
});
