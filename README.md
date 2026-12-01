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

Open [http://127.0.0.1:5502](http://127.0.0.1:5502). GitHub Pages alone cannot serve the app's API or battle runtime.

## Deploy

The root [`render.yaml`](render.yaml) defines a Render web service for the full Node.js app. In Render, create a Blueprint from this private GitHub repository and sync the `main` branch. The configured Free service is public; free instances can spin down after inactivity, and usage beyond included limits may cause suspension or charges if billing is enabled. Browser teams and favorites remain on each visitor's device.

Historical numbered snapshots, installed dependencies and local-only instructions are intentionally excluded from this source repository. Browser teams and favorites are stored locally; export them from the app before changing browser profiles or computers.
