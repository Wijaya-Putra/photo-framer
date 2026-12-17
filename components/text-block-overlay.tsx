"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { PALETTE_ID, dropTextBlock, type FramePlan, type Rect, type TextBlock } from "@/lib/frame-plan";

type Move = Pick<TextBlock, "side" | "inset" | "along">;

/** The arrow key steps, as a fraction of the Framed Photo width. */
const STEP = 0.005;
const BIG_STEP = 0.05;

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The Preview with an outline box over each Text Block and the Palette of its Frame Plan.
 * The user drags a box, or selects it and moves it with the arrow keys; `onMove` runs once per drop.
 * The boxes use percentages of the plan, so they stay on their Text Blocks when the window resizes.
 */
export function TextBlockOverlay({
  plan,
  onMove,
  children,
}: {
  plan: FramePlan;
  onMove: (id: string, move: Move) => void;
  children: ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null);
  // The drag offset in output px. It belongs to one plan, so it ends when the new plan comes after the drop.
  const [drag, setDrag] = useState<{ plan: FramePlan; id: string; dx: number; dy: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  const scale = () => plan.width / (area.current?.getBoundingClientRect().width || plan.width);

  // The movable boxes: the Text Blocks and the Palette.
  const items: { id: string; label: string; box: Rect }[] = plan.textBlocks.map((b) => ({
    id: b.id,
    label: `Move the text ${b.runs.map((r) => r.text).join("")}`,
    box: b.box,
  }));
  if (plan.palette) items.push({ id: PALETTE_ID, label: "Move the Palette", box: plan.palette.box });

  const drop = (id: string, dx: number, dy: number) => {
    const { box } = items.find((b) => b.id === id)!;
    onMove(id, dropTextBlock(plan, id, { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy }));
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent<HTMLDivElement>, id: string) => {
    if (!start.current) return;
    const k = scale();
    setDrag({ plan, id, dx: (e.clientX - start.current.x) * k, dy: (e.clientY - start.current.y) * k });
  };
  const up = (e: PointerEvent<HTMLDivElement>, id: string) => {
    if (!start.current) return;
    const k = scale();
    const [dx, dy] = [(e.clientX - start.current.x) * k, (e.clientY - start.current.y) * k];
    start.current = null;
    // A click without a drag moves nothing, so it renders nothing.
    if (dx || dy) {
      setDrag({ plan, id, dx, dy });
      drop(id, dx, dy);
    } else setDrag(null);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>, id: string) => {
    const dir = ARROWS[e.key];
    if (!dir) return;
    e.preventDefault();
    const step = (e.shiftKey ? BIG_STEP : STEP) * plan.width;
    drop(id, dir[0] * step, dir[1] * step);
  };

  return (
    <div ref={area} className="relative inline-block max-w-full leading-[0]">
      {children}
      {items.map((b) => {
        const d = drag && drag.plan === plan && drag.id === b.id ? drag : null;
        return (
          <div
            key={b.id}
            role="button"
            tabIndex={0}
            aria-label={b.label}
            onPointerDown={down}
            onPointerMove={(e) => move(e, b.id)}
            onPointerUp={(e) => up(e, b.id)}
            onPointerCancel={() => {
              start.current = null;
              setDrag(null);
            }}
            onKeyDown={(e) => key(e, b.id)}
            // touch-action none: a finger drag moves the box, it does not scroll the page.
            className="absolute cursor-grab touch-none rounded-sm outline-1 outline-dashed outline-sky-500/70 hover:outline-2 focus-visible:outline-2 focus-visible:outline-solid active:cursor-grabbing"
            style={{
              left: `${(b.box.x / plan.width) * 100}%`,
              top: `${(b.box.y / plan.height) * 100}%`,
              width: `${(b.box.width / plan.width) * 100}%`,
              height: `${(b.box.height / plan.height) * 100}%`,
              transform: d ? `translate(${(d.dx / b.box.width) * 100}%, ${(d.dy / b.box.height) * 100}%)` : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
