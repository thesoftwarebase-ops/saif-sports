# saif-sports

## Local and build modes

The data provider can be chosen per command; no `.env` edit is needed.

| Command | Data source |
| --- | --- |
| `npm run dev:mock` | In-memory mock data |
| `npm run dev:prod` | MongoDB (production data) |
| `npm run build:mock` | Mock build |
| `npm run build:prod` | Production build (MongoDB) |
| `npm run start:mock` | Serve the mock build |
| `npm run start:prod` | Serve the production build |

`prod` sets `DATA_PROVIDER=atlas`, the DB-backed mode flag used by the
self-hosted MongoDB on the VPS; it also has a `production` alias
(`dev:production`, `build:production`, `start:production`).

`DATA_PROVIDER` in `.env` is only the fallback when a plain `npm run dev`,
`npm run build` or `npm start` is used.

## Checks

```powershell
npm run typecheck
npm run lint
npm test
```
