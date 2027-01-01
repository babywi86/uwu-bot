# uwu system

Discord bot built on Node.js 20+ and discord.js v14. This release extends the original bot without replacing its existing moderation, staff, owner and DM features.

## Requirements
- Node.js 20 or newer
- Discord bot token and application/server IDs
- Message Content and Server Members privileged intents enabled in the Discord Developer Portal

## Setup
1. Run `npm install`.
2. Copy `.env.example` to `.env` locally, or configure the values as Replit Secrets.
3. Set `DISCORD_TOKEN`, `OWNER_ID`, `CLIENT_ID`, and `GUILD_ID`. Optionally set `FATECORE_BOT_ID` to the exact FateCore bot ID.
4. Run `npm start`.

## Replit
Import this branch/repository into Replit, select Node.js 20+, add the variables above under **Tools → Secrets**, then run `npm install` and `npm start`. Keep the `data/` directory on persistent storage; ephemeral deployments can lose JSON data when replaced.

## New controls

### `#vip` — owner-only panel
- Bot identity, status and activity overview.
- Change bot username and avatar through Discord API, subject to Discord restrictions/rate limits.
- Change status and activity.
- Change prefix and owner greeting.
- Enable/disable command groups and individual commands.
- Configure allowed role IDs and aliases.
- Review captured FateCore observations.

### `#cmd` — command directory
Lists existing bot commands by category and captured FateCore observations. Captured observations are reference material, not executable command implementations.

## Persistent data
Runtime JSON files are created in `data/`:
- `settings.json`: prefix, greeting, feature flags and presence.
- `commands.json`: enabled state, role restrictions and aliases.
- `fate-capture.json`: deduplicated visible FateCore messages, Embeds and component metadata.

The original `permissions.json` continues to store owner/mod lists and No Roles role backups.

## FateCore limitations
The bot can observe only messages and component metadata visible to it in channels it can access. It cannot read another bot's private source code, hidden interaction logic, ephemeral responses it cannot see, or backend APIs. A captured button custom ID does not provide a supported way to execute the other bot's function. Equivalent functionality requires source code supplied with permission, an official API/SDK, or a documented integration from the FateCore developer.

## Discord limitations
- Username/avatar updates are subject to Discord API permissions and rate limits.
- Banner editing is not exposed as a supported discord.js v14 bot-user operation in this implementation; no fake banner button is provided.
- Slash command registration for the original `dm` and `dmall` commands is retained.

## Verification
Run `npm run check`. It performs JavaScript syntax checks and verifies important original features and the 10-minute owner cooldown. It is not a live end-to-end Discord test.

## Security
Never commit `.env`, tokens, or private keys. Use Replit Secrets or environment variables. VIP actions are restricted to the configured owner list.
