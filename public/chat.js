// Draws what the studio's tools returned under the answer: the free times as a short list, a request as a ticket.
// The values enter the page as text, never as HTML.

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function lastResult(turn, name) {
  const done = turn.tools.filter(({ call, result }) => call.name === name && result);
  try {
    return JSON.parse(done.at(-1)?.result);
  } catch {
    return null; // No call yet, or a tool error written in words.
  }
}

const shortDay = (date) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

function ticket({ session, date, time, minutes, note }) {
  const card = el('div', 'ticket');
  card.append(el('strong', '', `${shortDay(date)}, ${time}`), el('span', '', `${session}, ${minutes} min`), el('small', '', note));
  return card;
}

function times({ free }) {
  const list = el('ul', 'times');
  for (const { date, times: slots } of free.slice(0, 5)) {
    const row = el('li');
    const group = el('span', 'slots');
    group.append(...slots.map((slot) => el('span', 'slot', slot)));
    row.append(el('b', '', shortDay(date)), group);
    list.append(row);
  }
  return list;
}

document.querySelector('aiconnect-chat').renderToolResults = (turn) => {
  const booking = lastResult(turn, 'request_booking');
  if (booking) return ticket(booking);
  const found = lastResult(turn, 'find_free_times');
  return found?.free.length ? times(found) : null;
};
