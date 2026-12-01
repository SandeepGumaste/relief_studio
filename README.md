# Relief Studio

A browser-based parametric 3D wall-art generator. Complete editable source, including honeycomb layouts, movement points, and the stronger 0–10 lean implementation.

## Requirements

- Node.js 22.12 or newer (Node 22 LTS recommended; `.nvmrc` is included).
- npm and a modern browser with WebAssembly. WebGL enables GPU rendering; an interactive software renderer is included as a fallback.
- No backend, API keys, database, accounts, or ChatGPT sign-in are required for this standalone app.

## Run locally

Extract this folder, open a terminal in it, and run:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Keep the terminal running while developing.

## Production build

```sh
npm run build
npm run preview
```

Publish the contents of `dist/` to a static web host. Serve them over HTTP or HTTPS; opening `dist/index.html` directly with `file://` does not support module workers reliably. The build uses relative asset paths so it can also live below a repository subpath.

### Netlify or Vercel

Import your repository. The included configuration files use:

- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `dist`
- Node: 22.12 or newer

For another static host, use the same build command and publish directory. There are no environment variables. The host must serve JavaScript modules, workers, and `.wasm` files; standard static hosts support these. Recommended WASM MIME type: `application/wasm`.

## Upload to your Git repository

Copy this folder's contents into your repository root, including dotfiles, then commit and push. Do not upload `node_modules/`, `.verification/`, or `dist/` to the source branch; `.gitignore` excludes them.

For a new local repository:

```sh
git init
git add .
git commit -m "Add Relief Studio wall art generator"
git branch -M main
git remote add origin YOUR_REPOSITORY_URL
git push -u origin main
```

Replace `YOUR_REPOSITORY_URL` with your repository URL. For an existing repository, use its existing remote and branch. This package contains no Git history, deployment identity, credentials, or installed dependencies.

## Features

- React + TypeScript + Tailwind CSS + Vite.
- Three.js, React Three Fiber, and drei for the 3D preview; numbered SVG assembly map and software-rendered fallback.
- Square and staggered honeycomb layouts, 5–30 rows and columns, dimensions in millimeters.
- Sine ripples, radial ripples, seeded Perlin noise, and diagonal ridges.
- Chamfered, curved-wave, and hexagonal profiles; 2–5 filament colors assigned by height or phase.
- Up to eight draggable Vortex, Magnet, and Current points with strength, lean, radius, and flow controls.
- Lean 0–10 shears the upper body from its fixed seating rim. At full local influence, 10 produces a 65-degree centerline tilt before the small default crest bias. Tops can project beyond their cells; sockets stay fixed. Overall dimensions and bed estimates include actual mesh bounds.
- Modular carriers, split pegs, frame sections, open honeycomb carriers, and carrier-only/exploded/wall previews.
- Browser-local draft persistence and JSON project save/open.

## Print exports

The export worker uses the installed `manifold-3d` WASM package to process geometry. Vite bundles the WASM asset; there is no external geometry service.

**3MF:** Native Core/Production model package with external grouped objects, colors, UUIDs, relationships, thumbnails, suggested print metadata, print-plan JSON, and A4 assembly/checklist PDFs. Virtual plates are separated along X by bed width + 40 mm. This is a portable geometry package; proprietary slicer plate/filament assignment is not guaranteed. Review and arrange each plate in your slicer.

**STL ZIP:** Individual binary STLs grouped by filament, `Base_Grids/`, and `Frame/`, with A4 assembly/checklist PDFs, print plan, and project JSON.

The PDFs use fixed mounting footprints and row/column IDs. Print them on A4 at Actual Size / 100%. Material estimates use geometric solid PLA at 1.24 g/cm³; actual sliced usage depends on walls, infill, supports, and waste.

High lean can overlap neighboring tiles and require supports. Print a small fit sample before a full batch. Carrier strength, wall fixings, tolerances, and physical assembly have not been validated by physical testing. The bezel is decorative. Honeycomb cells are full hexagons with a zigzag perimeter inside a rectangular bezel; irregular Voronoi tessellation is not implemented.

## Verification

```sh
npm run verify:lean
npm run verify
npm run build
```

`verify:lean` checks the lean range, progressive deformation, 65-degree geometry, fixed sockets, volume preservation, all profiles/layouts, and both archive formats.

`verify` checks the other geometry, carrier connectivity and digital interference, dimensions, and exports. It writes sample archives to `.verification/`. It is more computationally intensive because it includes a 30×30 layout. Neither check simulates a physical print or a complete slicer.

The included GitHub Actions workflow installs dependencies, runs the focused lean checks, and builds on pushes and pull requests.

## Source map

| File | Purpose |
| --- | --- |
| `src/App.tsx` | Controls, state, project import/export, export UI |
| `src/model.ts` | Parametric meshes, movement fields, carriers, dimensions, estimates |
| `src/Scene.tsx` | GPU viewport and numbered assembly map |
| `src/SoftwareScene.tsx` | Interactive CPU rendering fallback |
| `src/MovementPlan.tsx` | Point placement and movement editing |
| `src/export.worker.ts` | Background export entry point and WASM asset import |
| `src/exporter.ts` | Manifold processing, STL ZIP and 3MF packaging |
| `src/documents.ts` | A4 assembly guides and print checklists |
| `src/style.css` | Tailwind import and application styling |
| `scripts/verify*.ts` | Geometry and archive checks |

`package-lock.json` pins the dependency tree. Third-party libraries retain their own licenses in their installed packages. Choose the license you want for your own repository before distributing it publicly.
