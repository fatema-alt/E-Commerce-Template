"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";

// Puck clears canvas selection on bubbled clicks. Keep widget interactions local
// so that this unrelated store update cannot remount nested slot state.
export function InteractiveSurface({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      className={className}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export type TextItem = { title: string; body: string };
export function AccessibleTabs({
  items,
  initialTab,
}: {
  items: TextItem[];
  initialTab: number;
}) {
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const id = useId();
  const [selected, setSelected] = useState(initialTab);
  const active = Math.max(0, Math.min(selected, items.length - 1));
  if (!items.length)
    return (
      <p className="lab-collection-empty">
        No tabs yet. Add an item in Content.
      </p>
    );
  return (
    <InteractiveSurface className="lab-tabs">
      <div role="tablist" aria-label="Content tabs">
        {items.map((item, index) => (
          <button
            key={index}
            type="button"
            disabled={!ready}
            role="tab"
            id={`${id}-tab-${index}`}
            aria-controls={`${id}-panel-${index}`}
            aria-selected={active === index}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setSelected(index)}
            onKeyDown={(event) => {
              let next = index;
              if (event.key === "ArrowRight") next = (index + 1) % items.length;
              else if (event.key === "ArrowLeft")
                next = (index + items.length - 1) % items.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = items.length - 1;
              else return;
              event.preventDefault();
              setSelected(next);
              event.currentTarget.ownerDocument
                .getElementById(`${id}-tab-${next}`)
                ?.focus();
            }}
          >
            {item.title}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={index}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={active !== index}
          tabIndex={0}
        >
          {item.body}
        </div>
      ))}
    </InteractiveSurface>
  );
}
