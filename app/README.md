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
- Responsive browser preview and Tauri desktop packaging

## Run in the browser

Requirements: Node.js 20+ and npm.

```bash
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
npm install
npm run tauri dev
```

Create a distributable package:

```bash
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
cos()
tan()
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
second-order differential equation with an initial slope of zero in the current
client. A function is evaluated on the actual world x-axis, so `ln(abs(x))`
works when the player starts away from x = 0 and stops when the curve reaches
an undefined point.

## Terrain and craters

Terrain is generated for every new match. A shot stops at the first solid
terrain point. That impact creates a crater. Shooting the same location again
increases the crater size and depth. If terrain circles overlap, one impact
damages every solid circle at that point.

## Project structure

```text
src/                 TypeScript game client
src-tauri/           Tauri/Rust desktop shell
dist/                Vite production output
../rsc/              Original Graphwar assets
../src/              Original Java implementation
```

## License

Graphwar is distributed under the GPL-3.0 license. See
[`../COPYING`](../COPYING) for the full license text and retain attribution
when redistributing modified versions.
