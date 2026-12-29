# Graphwar

Graphwar is a mathematical artillery game. Instead of choosing a conventional
angle and power, each shot is a function drawn on a Cartesian battlefield.

This directory contains the new **Tauri 2 desktop client**. The original Java
implementation remains in the repository root for reference and attribution.

## Features

- Local two-player matches
- Random player positions
- Random circular terrain that can overlap
- Visible, animated mathematical trajectories
- Craters that deepen when the same area is hit repeatedly
- End-of-match screen with replay
- Two soldiers per player, turn timer, per-soldier firing angles for `y''`,
  and persistent function history
- Responsive browser preview and Tauri desktop packaging

## Run in the browser

Requirements: Node.js 20+ and npm.

```bash
cd app
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:5173/
```

## Deploy to GitHub Pages

Every push to `master` runs `.github/workflows/deploy-pages.yml` and deploys the
web client to:

```text
https://mikolajwojtowicz.github.io/graphwar/
```

In the repository settings, set **Pages → Build and deployment → Source** to
**GitHub Actions** once. Tauri builds are not deployed to Pages; Pages hosts
the Vite web version.

## Run as a desktop app

Requirements: Rust, the Tauri system prerequisites, and npm.

```bash
cd app
npm install
npm run tauri dev
```

Create a distributable package:

```bash
cd app
npm run tauri build
```

On Apple Silicon macOS, the DMG is written to:

```text
src-tauri/target/release/bundle/dmg/
```

## Function syntax

The current normal-function mode accepts expressions using:

```text
x
+  -  *  /  ^
sqrt()
log()
ln()
log10()
log2()
abs()
sin()
sen()
cos()
tan() / tg()
asin() / arcsin()
acos() / arccos()
atan() / arctan()
exp()
```

Examples:

```text
sin(x / 2) * 4
x ^ 2 / 12
ln(abs(x) + 1) * 3
sqrt(abs(x)) * 2
arcsin(sin(x / 3))
```

`ln(x)` is the natural logarithm. The game translates each function so that
the curve passes through the active player's position.

`log(x)` is base 10. `sen(x)` is an alias for `sin(x)`, and `tg(x)` is an
alias for `tan(x)`, matching the notation documented by the Graphwar Guide.

Inverse trigonometric functions return radians. For logarithms, the expression
must be defined at the starting point used by the shot; use `ln(abs(x) + 1)`
instead of `ln(x)` when you need a curve defined at zero.

### Other Examples from Graphwar

The original Graphwar examples are accepted, including their equation
prefixes:

```text
y = ((x - 3) ^ 2) / 20
y = ln(abs(x))
y = sin(x / 20) * 5
y' = 1.2 ^ x
y'' = (1.2 ^ (-(x + 3) ^ 2)) * (20 * (-y))
```

`y'` is solved as a first-order differential equation. `y''` is solved as a
second-order differential equation. The firing-angle slider and `↑`/`↓`
shortcuts set the initial slope for `y''`; normal and `y'` modes follow the
function's own tangent. A function is evaluated on the actual world x-axis, so
`ln(abs(x))` works when the player starts away from x = 0 and stops when the
curve reaches an undefined point.

## Rules reflected from the Graphwar Guide

The implementation follows the gameplay principles summarized in
[Cmd-GZ/graphwar-guide](https://github.com/Cmd-GZ/graphwar-guide):

- The battlefield is a Cartesian plane, approximately `[-25, 25] × [-15, 15]`.
- A normal function is vertically shifted so it passes through the firing
  soldier.
- A shot stops at terrain or the battlefield boundary. Undefined or
  non-finite function values end the shot.
- A shot can eliminate teammates or enemies, and continues after hitting a
  soldier.
- Terrain impacts create holes; repeated impacts deepen the same crater.
- ODE modes use fourth-order Runge–Kutta integration.

Useful constructions from the guide also work directly in the input:

```text
((20)/(1+exp(-12*(x-4))))
(8)/(1+40*(x-6)^2)
0.5*8*(abs(x-2)-abs(x-8))
((sin(x))/(1+exp(-10*(x-3))))
1/sqrt(1-x^2)
```

## Terrain and craters

Terrain is generated for every new match. A shot stops at the first solid
terrain point. That impact creates a crater. Shooting the same location again
increases the crater size and depth. If terrain circles overlap, one impact
damages every solid circle at that point.

## Project structure

```text
app/src/              TypeScript game client
app/src-tauri/        Tauri/Rust desktop shell
app/dist/             Vite production output
rsc/                  Original Graphwar assets
src/                  Original Java implementation
```

## License

Graphwar is distributed under the GPL-3.0 license. See
[`COPYING`](COPYING) for the full license text and retain attribution
when redistributing modified versions.
