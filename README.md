# A trainer's website whose chat knows the free times

A demo site for a made up personal training studio. Visitors ask the chat about prices, free times and the cancellation rule, and it answers from the studio's own data. The chat is [AI Connect](https://github.com/tensorpass/aiconnect) by TensorPass, so each answer runs on the visitor's AI account and the site needs no AI key of its own.

I build booking software for personal trainers, so I picked questions their clients ask: what is free, what it costs, can I cancel.

## How it works

| Part | File |
| --- | --- |
| The page and the chat element | `public/index.html` |
| Cards for free times and booking requests | `public/chat.js` |
| MCP server (Netlify Function at `/api/mcp`) | `netlify/functions/mcp.mjs`, `src/mcp.mjs` |
| Prices, opening hours and booking rules | `src/studio.mjs` |

The chat has three tools:

- `list_sessions` returns prices, lengths and the cancellation rule.
- `find_free_times` returns free start times for up to 14 days.
- `request_booking` checks one chosen time. It is the only tool marked as one that writes, so with `approval="ask"` the visitor confirms it first.

## Choices

- **The rules live on the server.** The model can ask for any time. The server refuses a past date, a closed day or a taken time, and says which times are free instead.
- **"Tomorrow" is worked out on the studio's clock.** The free times tool returns today's date in Belgrade, whatever clock the server or the visitor uses.
- **No personal data.** The tools have no field for a name, an email or a phone number, and the instructions tell the model not to ask for them.
- **No dependencies.** The function takes a web `Request` and returns a `Response`, and the MCP part needs only a few methods. For anything larger I would use the official MCP SDK.

## Run it

You need Node 22 or later.

```
npm run dev
npm test
```

Then open http://localhost:7110.

## Put it on Netlify

1. Deploy this folder. `netlify.toml` holds the settings, and there is no build step.
2. Get a free site key for your domain: https://tensorpass.app/docs/quickstart/site-key
3. Replace the key in `data-site-key` in `public/index.html` with yours and deploy again. The key is public. Without it, visitors have to connect their own AI account before the first answer.

## Limits

- The studio, its prices and its address are invented.
- There is no real diary. A fixed rule marks some times as taken, and a booking request is not stored.
- The server answers with plain JSON and has no sessions or streaming, because these tools finish at once.

Built by [Miroslav Marković](https://wizflowdev.com) with Claude Code.
