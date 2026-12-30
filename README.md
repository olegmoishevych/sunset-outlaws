# Sunset Outlaws

[**Play Sunset Outlaws in your browser**](https://sunset-outlaws.lucidsugar512.chatgpt.site)

Sunset Outlaws is a real-time Western arena shooter for two players. Challenge a friend with an invite link, share a keyboard, or practice against a bot. The game interface is in Russian.

![The fox and raccoon gunslingers](public/fighters.webp)

## The duel

Start with five hearts and a six-shooter. Knock out your rival or finish the 75-second round with more hearts. The revolver reloads automatically.

- Dodge bullets with a dash. Barrels stop gunfire, while crates break after four hits.
- Grab the sheriff’s star in the center to refill your revolver and fire triple shots for five seconds.
- Watch for the warning circles. Two spiked cacti enter every 12 seconds and chase the players around cover. Shoot them or dash through them before they strike.

## Controls

| Mode | Move | Fire | Dash |
| --- | --- | --- | --- |
| Online or practice | WASD or arrow keys | Aim and hold left mouse, or hold Space for auto-aim | Shift |
| Shared keyboard · Fox | WASD | Space | Left Shift |
| Shared keyboard · Raccoon | Arrow keys | Enter | Right Shift |
| Touch | Left stick | Hold the right stick for auto-aim or drag to aim | Lightning button |

For an online duel, choose **Играть вдвоём**, copy the invitation link, and send it to a friend. Your friend opens the link and selects **Войти в дуэль**.

## How it works

React and Canvas render the arena. A shared TypeScript simulation runs at 60 ticks per second. When a WebRTC data channel is available, browsers exchange player inputs directly. The game falls back to HTTPS when a direct connection is unavailable. Direct connections may reveal your IP address to your opponent.

A Cloudflare Worker running Vinext validates input batches, advances the simulation, and records the score in D1. Clients replay late inputs from the latest server checkpoint.

## Run locally

Use Node.js 22.13 or newer and npm. From a fresh checkout, run the following commands. Apply the SQL migration only once per local database.

```sh
npm run install:ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_massive_gamma_corps.sql
npm start
```

Open the local URL printed by Wrangler. For development with hot reload, stop Wrangler and run `npm run dev`. Local data stays separate from the hosted game.

The live game is hosted on ChatGPT Sites. Pushing to GitHub does not update the live deployment.
