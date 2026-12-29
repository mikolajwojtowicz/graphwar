# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Tauri 2, Vite, TypeScript, and a canvas-based game client

## Users

Players who want a quick local desktop version of Graphwar with the original mathematical-artillery mechanic.

## Product Purpose

Graphwar is a turn-based artillery game where players defeat opponents by firing trajectories defined by mathematical functions. Success means a player can understand the battlefield, enter a function, fire, and see the result without needing the legacy Java runtime.

## Positioning

The shot is authored as a mathematical expression rather than a conventional angle-and-power pair; the graph itself is the weapon.

## Operating Context

The first release is a desktop app packaged with Tauri. It supports local two-player matches and is designed to grow into online rooms later.

## Capabilities and Constraints

The first playable slice includes a Cartesian battlefield, two soldiers, normal function mode, turn switching, collision checks, invalid-expression feedback, and responsive desktop layout. Differential-equation modes, online multiplayer, and the legacy Java networking protocol remain open decisions.

## Brand Commitments

Keep the name Graphwar and preserve the original project's GPL-3.0 license and attribution.

## Evidence on Hand

The original Java implementation and art assets are in the repository root, especially `src/`, `rsc/`, `README.md`, and `COPYING`.

## Product Principles

- The equation is the primary control.
- The battlefield stays readable while the mathematics stays visible.
- A failed expression explains how to recover.
- A local match should be playable without an account or server.

## Accessibility & Inclusion

Controls must be keyboard reachable, use visible focus states, and keep text and game-state colors distinguishable without relying on color alone.
