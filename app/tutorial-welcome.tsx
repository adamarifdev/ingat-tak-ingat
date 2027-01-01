"use client";
import { ArrowRight } from "lucide-react";
import "./tutorial-welcome.css";
export function TutorialWelcome({
  start,
  skip,
  pending = false,
}: {
  start: () => void;
  skip: () => void;
  pending?: boolean;
}) {
  return (
    <section className="tutorialWelcome">
      <img className="mascotArt" src="/mascot-vintage-6f6bed43.webp" width={520} height={330} alt="" />
      <h2>First time playing?</h2>
      <button className="btn" disabled={pending} onClick={start}>
        Teach me how to play <ArrowRight />
      </button>
      <button className="ghost" disabled={pending} onClick={skip}>
        I already know how to play
      </button>
    </section>
  );
}
