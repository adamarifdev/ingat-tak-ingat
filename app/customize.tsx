"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  lists,
  isOwned,
  milestone,
  unlockLabel,
  type Cosmetics,
  type Category,
  type Progress,
  type CosmeticItem,
} from "../lib/cosmetics";
import { LockKeyhole, Check, ChevronRight, X, ArrowLeft } from "lucide-react";
import { MedalArt, TitleMark } from "./insignia";
import { CollectionPager } from "./collection-pager";

type Filter = "All" | "Owned" | "Locked" | "Equipped";
const categories = [
  ["back", "Cards"],
  ["theme", "Tables"],
  ["title", "Titles"],
  ["badges", "Badges"],
] as const;
type Entry = { category: Category; item: CosmeticItem };
const catalog: Entry[] = categories.flatMap(([category]) =>
  lists[category].map((item) => ({ category, item })),
);
function Art({
  category,
  item,
  mini = false,
  name = "",
}: Entry & { mini?: boolean; name?: string }) {
  switch (category) {
    case "back":
      return (
        <span data-back={item.id} className="collectionCard">
          <span className="card hiddenCard">
            <b />
          </span>
        </span>
      );
    case "theme":
      return <span data-theme={item.id} className="collectionTable" />;
    case "title":
      return (
        <span className="collectionIdentity">
          {!mini && (
            <>
              <span className="avatar">{name.slice(0, 2).toUpperCase()}</span>
              <b>@{name}</b>
            </>
          )}
          <TitleMark item={item} />
        </span>
      );
    case "badges":
      return <MedalArt id={item.id} />;
  }
}
function Overlay({
  label,
  children,
  close,
}: {
  label: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      className="collectionDialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {children}
    </dialog>
  );
}
export function Reward({
  code,
  selected,
  pending,
  name,
  equip,
  close,
}: {
  code: string;
  selected: Cosmetics;
  pending: boolean;
  name: string;
  equip: (value: Cosmetics) => void;
  close: () => void;
}) {
  const entry = catalog.find((e) => e.category + ":" + e.item.id === code)!;
  const { item, category } = entry;
  return (
    <Overlay
      label="New reward"
      close={() => {
        if (!pending) close();
      }}
    >
      <div className="unlockArt" data-rarity={item.rarity}>
        <small>
          {category === "badges"
            ? "Achievement earned"
            : "New " +
              { back: "card back", theme: "table", title: "title" }[category]}
        </small>
        <div className="artFrame">
          <Art {...entry} name={name} />
        </div>
        <span className="grade">{item.rarity}</span>
        <h2>{item.name}</h2>
        <div className="rewardChoices">
          {category !== "badges" && (
            <button
              className="btn"
              disabled={pending}
              onClick={() => equip({ ...selected, [category]: item.id })}
            >
              Equip
            </button>
          )}
          <button className="ghost" disabled={pending} onClick={close}>
            Continue
          </button>
        </div>
      </div>
    </Overlay>
  );
}
type Props = {
  selected: Cosmetics;
  progress: Progress;
  change: (value: Cosmetics) => void;
  loaded: boolean;
  pending: boolean;
  name: string;
  badges: string[];
  published: boolean;
  fresh: string[];
  inspect: (key: string) => void;
  exit: () => void;
  retry: () => void;
};
export function Customize({
  selected,
  progress,
  change,
  loaded,
  pending,
  name,
  badges,
  published,
  fresh,
  inspect,
  exit,
  retry,
}: Props) {
  const [category, setCategory] = useState<Category>("back"),
    [filters, setFilters] = useState<Partial<Record<Category, Filter>>>({});
  const filter = filters[category] || "All";
  const [views, setViews] = useState<
    Record<string, { page: number; preview?: string }>
  >({});
  const [matching, setMatching] = useState(false);
  const key = category + filter,
    view = views[key];
  const equipped = category === "badges" ? "" : selected[category];
  const owned = (i: CosmeticItem) =>
    category === "badges" ? progress.collectionTest===true || badges.includes(i.id) : isOwned(i, progress);
  const items = lists[category],
    filtered = items.filter(
      (i) =>
        filter === "All" ||
        (filter === "Owned" && owned(i)) ||
        (filter === "Locked" && !owned(i)) ||
        (filter === "Equipped" && i.id === equipped),
    );
  const count = Math.max(1, Math.ceil(filtered.length / 6)),
    page = Math.min(count - 1, view?.page || 0);
  const focus =
    filtered.find((i) => i.id === view?.preview) ||
    filtered.find((i) => i.id === equipped) ||
    filtered[0];
  const related =
    focus && category !== "badges"
      ? catalog.filter((e) => e.item.set === focus.set && e.item !== focus)
      : [];
  const [now, total, unit] = focus
    ? milestone(focus, progress, owned(focus))
    : [0, 1, ""];
  const active = focus?.id === equipped;
  function select(i: CosmeticItem, c = category) {
    const cross = c !== category;
    const target = cross ? c + "All" : key;
    setViews((old) => ({
      ...old,
      [target]: {
        page: cross ? Math.floor(lists[c].indexOf(i) / 6) : page,
        preview: i.id,
      },
    }));
    if (cross) {
      setCategory(c);
      setFilters((old) => ({ ...old, [c]: "All" }));
    }
    setMatching(false);
    const id = c + ":" + i.id;
    if (fresh.includes(id)) inspect(id);
  }
  const status =
    focus && (active ? "Equipped" : owned(focus) ? "Owned" : "Locked");
  return (
    <section className="collection" aria-label="Collection">
      <div className="collectionHeading">
        <button aria-label="Back" onClick={exit}>
          <ArrowLeft size={21} />
        </button>
        <h2>Collection</h2>
      </div>
      <div
        className="collectionTabs"
        role="group"
        aria-label="Collection category"
      >
        {categories.map(([k, label]) => (
          <button
            key={k}
            aria-pressed={category === k}
            onClick={() => setCategory(k)}
          >
            {label}
            {fresh.some((id) => id.startsWith(k + ":")) && <i />}
          </button>
        ))}
      </div>
      <div className="inspect" data-rarity={focus?.rarity}>
        {focus ? (
          <>
            <div className="artFrame" key={category + focus.id}>
              <Art category={category} item={focus} name={name} />
            </div>
            <div className="details" aria-live="polite">
              <span className="grade">{focus.rarity}</span>
              <h3>{focus.name}</h3>
              {category === "badges" ? (
                <small>{focus.description}</small>
              ) : (
                <button
                  className="seeSet"
                  disabled={!related.length}
                  onClick={() => setMatching(true)}
                >
                  {focus.set} Collection
                  {related.length > 0 && <ChevronRight size={14} />}
                </button>
              )}
              <div className="progressLine">
                {loaded
                  ? progress.collectionTest===true
                    ? "Test access"
                    : unit === "Default"
                    ? unit
                    : Math.min(now, total) + " / " + total + " " + unit
                  : "…"}
              </div>
              <div className="inspectAction">
                {!loaded ? (
                  pending ? (
                    <span>Loading…</span>
                  ) : (
                    <button onClick={retry}>Retry</button>
                  )
                ) : category === "badges" ||
                  !owned(focus) ||
                  (active && published) ? (
                  <span>
                    {owned(focus) ? (
                      <Check size={14} />
                    ) : (
                      <LockKeyhole size={13} />
                    )}
                    {status}
                  </span>
                ) : (
                  <>
                    <button
                      disabled={pending}
                      onClick={() =>
                        change({ ...selected, [category]: focus.id })
                      }
                    >
                      {active ? "Save equipped" : "Equip"}
                    </button>
                    {!active && <small>Owned</small>}
                  </>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="nothing">No {filter.toLowerCase()} items</div>
        )}
      </div>
      <div className="collectionTools">
        <div role="group" aria-label="Filter collection">
          {(
            [
              "All",
              "Owned",
              "Locked",
              ...(category === "badges" ? [] : ["Equipped"]),
            ] as Filter[]
          ).map((k) => (
            <button
              key={k}
              aria-pressed={filter === k}
              onClick={() => setFilters((old) => ({ ...old, [category]: k }))}
            >
              {k}
            </button>
          ))}
        </div>
        <small>
          {loaded ? items.filter(owned).length + "/" + items.length : "…"} owned
        </small>
      </div>
      <CollectionPager
        key={key}
        page={page}
        count={count}
        go={(p) =>
          setViews((old) => ({
            ...old,
            [key]: {
              preview: focus?.id,
              page: Math.max(0, Math.min(p, count - 1)),
            },
          }))
        }
        render={(p) =>
          filtered.slice(p * 6, p * 6 + 6).map((i) => (
            <button
              key={i.id}
              className="collectionItem"
              data-rarity={i.rarity}
              aria-label={[
                i.name,
                i.rarity,
                unlockLabel(i),
                i.id === equipped ? "Equipped" : owned(i) ? "Owned" : "Locked",
                fresh.includes(category + ":" + i.id) ? "New" : "",
              ]
                .filter(Boolean)
                .join(", ")}
              aria-pressed={focus === i}
              onClick={() => select(i)}
            >
              <span className="artFrame">
                <Art category={category} item={i} mini />
              </span>
              <span className="itemState">
                {fresh.includes(category + ":" + i.id) ? (
                  <strong>New</strong>
                ) : i.id === equipped ? (
                  <Check size={15} />
                ) : loaded && !owned(i) ? (
                  <LockKeyhole size={12} />
                ) : null}
              </span>
              <span className="itemLabel">
                <i />
                {category === "title" ? i.rarity : i.name}
              </span>
            </button>
          ))
        }
      />
      {matching && focus && (
        <Overlay
          label={focus.set + " Collection"}
          close={() => setMatching(false)}
        >
          <div className="pairings">
            <button aria-label="Close" onClick={() => setMatching(false)}>
              <X size={18} />
            </button>
            <h3>{focus.set} Collection</h3>
            <div>
              {related.map((e) => (
                <button
                  key={e.category + e.item.id}
                  aria-label={e.item.name}
                  onClick={() => select(e.item, e.category)}
                >
                  <span className="artFrame">
                    <Art {...e} mini />
                  </span>
                  {e.category === "title" ? "Title" : e.item.name}
                </button>
              ))}
            </div>
          </div>
        </Overlay>
      )}
    </section>
  );
}
