# Dim Sum Parlor · `x.sum(dim=-1)`

The 3D portfolio of **Tianlang (Jackie) Chen** — Data Science @ University of Michigan.
2D companion site: [jackiectl.github.io](https://jackiectl.github.io).

> `dim` = dimension, `sum` = reduce. Dim Sum = 點心 = summing along a dimension.
> A stack of steamer baskets, reduced over the last axis, is one person.

![The room](docs/screenshot-room.jpg)

Click anywhere and the camera moves to the desk. The CRT is a real page — **DSP-OS**, running
in an iframe mapped onto the screen geometry — so the monitor is browsable, not a texture:

![DSP-OS on the CRT](docs/screenshot-crt.jpg)

## Credit

The 3D scene, the camera work and the CSS3D-on-a-CRT trick come from
**[henryjeff/portfolio-website](https://github.com/henryjeff/portfolio-website)** by
**Henry Heffernan**, used under the MIT License — see [LICENSE.md](LICENSE.md), which keeps
his copyright notice. The engine skeleton underneath is Bruno Simon's
[Three.js Journey](https://threejs-journey.com/) course template.

What is **not** his: everything on the monitor. `os.henryheffernan.com` is served from a
separate repository that carries no license, so this project ships its own — **DSP-OS**, in
[`src/inner/`](src/inner/), written from scratch and rendered from the same `profile.json`
that feeds the CV, the GitHub profile README and the 2D site.

## Content is data, never assets

Every project, timeline entry, skill and link on the CRT comes from
[`src/data/profile.json`](src/data/profile.json). Adding a project means adding one JSON
object — no code changes, no new textures, no model edits. Sections render as
`items.map(...)`, never as a fixed number of slots, and each list ends with an explicit
*敬請期待 · To be continued* placeholder, so the room reads as having room.

`profile.json` is a copy of the single source of truth kept alongside the other sites.
Refresh it with:

```bash
npm run sync-profile
```

## Develop

```bash
npm install
npm run dev     # http://localhost:8080      — the parlor
                # http://localhost:8080/os/  — DSP-OS on its own, handy for styling
npm run build   # static bundle in public/
```

`public/` is a plain static directory: the parlor at `/`, DSP-OS at `/os/` — one deploy, one
origin. Same-origin matters: the CRT's camera hand-off works by having the iframe
`postMessage` the cursor back out to the shell, which a cross-origin page cannot do.
