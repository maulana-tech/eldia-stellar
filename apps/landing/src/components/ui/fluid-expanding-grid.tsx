import { clsx } from "clsx";
import { LayoutGroup, motion } from "framer-motion";
import { useState } from "react";

/**
 * Three or four tiles on a two-by-two grid. Pressing a tile that shares its row makes it take the
 * whole row, and the tile it pushed out moves to the other row: framer-motion's shared layout does
 * the travel. Adapted from 21st.dev's fluid expanding grid to the landing's light look: the text is
 * ink on a white wash at the foot of the picture, and a picture with a transparent ground (the
 * glass icons) sits on a sky wash rather than filling the tile.
 */
export type GridItem = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  fit?: "cover" | "contain";
};

type Props = {
  items: GridItem[];
  className?: string;
  id?: string;
  t?: (s: string) => string;
};

const SPRING = { type: "spring" as const, stiffness: 100, damping: 25 };

export function FluidExpandingGrid({ items, className, id = "fluid-grid", t = (s) => s }: Props) {
  const [layout, setLayout] = useState(() => {
    const ids = items.map((item) => item.id);
    return { row1: ids.slice(0, 2), row2: ids.slice(2, 4) };
  });

  const expand = (itemId: string) => {
    const inRow1 = layout.row1.includes(itemId);
    const row = inRow1 ? layout.row1 : layout.row2;
    const other = inRow1 ? layout.row2 : layout.row1;
    if (row.length === 1) return;
    const neighbor = row.find((i) => i !== itemId);
    if (!neighbor) return;
    const moved = [neighbor, ...other.filter((i) => i !== neighbor)].slice(0, 2);
    setLayout(inRow1 ? { row1: [itemId], row2: moved } : { row1: moved, row2: [itemId] });
  };

  return (
    <div className={clsx("w-full", className)}>
      <LayoutGroup id={id}>
        <motion.div
          layout
          className="grid h-[460px] w-full grid-cols-2 grid-rows-2 gap-4 sm:h-[620px] sm:gap-5 lg:h-[720px]"
        >
          {items.map((item) => {
            const isRow1 = layout.row1.includes(item.id);
            const row = isRow1 ? layout.row1 : layout.row2;
            const selected = row.length === 1 && row[0] === item.id;
            const gridColumn = selected ? "1 / span 2" : row.indexOf(item.id) === 0 ? "1" : "2";
            return (
              <motion.button
                type="button"
                key={item.id}
                layoutId={`${id}-${item.id}`}
                onClick={() => expand(item.id)}
                aria-pressed={selected}
                style={{ gridRow: isRow1 ? 1 : 2, gridColumn }}
                className={clsx(
                  "group relative h-full w-full cursor-pointer text-left",
                  selected ? "z-30 cursor-default" : "z-10",
                )}
                transition={{ layout: SPRING }}
              >
                <motion.div
                  layoutId={`${id}-${item.id}-mask`}
                  className="absolute inset-0 overflow-hidden bg-[linear-gradient(180deg,#cfe3f4_0%,#e8f1f9_60%,#f6f9fc_100%)]"
                  style={{ borderRadius: 32 }}
                >
                  {/* biome-ignore lint/performance/noImgElement: static pictures from /public */}
                  <img
                    src={item.image}
                    alt=""
                    draggable={false}
                    className={clsx(
                      "absolute transition-[object-position] duration-1000 ease-in-out",
                      // An object, not a photo: kept clear of the words at the foot.
                      item.fit === "contain"
                        ? "right-[6%] top-[8%] h-[60%] w-[70%] object-contain object-right-top"
                        : clsx(
                            "inset-0 h-full w-full object-cover",
                            selected ? "object-[center_35%]" : "object-center",
                          ),
                    )}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(255,255,255,0.92)_0%,rgba(255,255,255,0.55)_32%,transparent_62%)]" />
                </motion.div>

                <motion.div
                  layout="position"
                  className="absolute inset-x-0 bottom-0 z-10 flex select-none flex-col p-5 sm:p-7"
                >
                  <motion.span
                    layout="position"
                    className="font-helvetica-neue text-3xl font-medium leading-none tracking-[-0.03em] text-[#00041F] sm:text-5xl"
                  >
                    {t(item.title)}
                  </motion.span>
                  <motion.span
                    layout="position"
                    className={clsx(
                      "font-helvetica-neue mt-2 text-[13px] leading-snug text-[#49484F] sm:text-base",
                      selected ? "max-w-[520px]" : "max-w-[340px]",
                    )}
                  >
                    {t(item.subtitle)}
                  </motion.span>
                </motion.div>

                <motion.div
                  layoutId={`${id}-${item.id}-border`}
                  className="pointer-events-none absolute inset-0 border border-[#18161B]/[0.06] transition-colors duration-500 group-hover:border-[#18161B]/15"
                  style={{ borderRadius: 32 }}
                />
              </motion.button>
            );
          })}
        </motion.div>
      </LayoutGroup>
    </div>
  );
}

export default FluidExpandingGrid;
