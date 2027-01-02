"use client";
import type { GameSound } from "../lib/game-feedback";

// Audio reset: intentionally silent until individual effects are approved.
// Keep existing event hooks and user preferences intact; no audio context,
// oscillators, buffers, or playback are created during the redesign.
export function unlockAudio(): void {}
export function gameSound(_kind: GameSound): void {}
