# Snota Labs Snake

A small browser snake game deployed at `https://snotalabs.com/snake/`.
`DESIGN.md` is the design record.

## Development

```bash
npm ci
npm run dev      # dev server at http://127.0.0.1:5173/
```

## Checks

```bash
npm run check
```

Runs, in order and stopping at the first failure: `lint` (Biome, warnings
fail), `format:check` (Biome; `npm run format` fixes), `typecheck` (`tsc`),
`test` (Vitest with jsdom), `build` and `audit`. CI runs the same steps as
the required check `check` on every pull request and push to `main`.

`npm test` runs the test suite alone.

### Audit gate

`npm run audit` runs `npm audit` over the whole dependency tree (everything
is a devDependency, and some of it ships in the service worker). It fails
on any advisory, at any severity, that is not listed in
`audit-accepted.json`, printed as `NOT ACCEPTED <id> ...`, and on any listed
entry no longer reported, printed as `STALE ...`. An advisory may be added
to the list only with a reason its code never reaches the browser (nothing
from it in `dist/`); otherwise fix it. Remove stale entries.

## Build

```bash
npm run build    # output in dist/
```

The build uses relative paths, so it works under any URL prefix.

## Docker

```bash
docker build -t snotalabs-snake .
docker run --rm -p 8081:80 snotalabs-snake
```

The app is then at `http://localhost:8081/`. `nginx.conf` serves only the
app's root and its own files; any other path is a 404.
