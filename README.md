# MIGUDEX

Prasant Baral's Pokémon explorer and competitive workbench.

The application source is in [`main/`](main/). See [main/README.md](main/README.md) for its features, architecture, data sources and detailed usage.

## Run locally

Requires Node.js 22 or later. From the repository root:

```powershell
Set-Location main
npm run setup
npm test
npm start
```

Open [http://127.0.0.1:5502](http://127.0.0.1:5502). The complete app uses its local Node server; GitHub Pages alone cannot serve its API or battle runtime.

Historical numbered snapshots, installed dependencies and local-only instructions are intentionally excluded from this source repository. Browser teams and favorites are stored locally; export them from the app before changing browser profiles or computers.
