import { useT } from "../i18n";
import { BlurIn } from "./BlurIn";
import { CurvedDivider } from "./CurvedDivider";
import { FluidExpandingGrid, type GridItem } from "./ui/fluid-expanding-grid";

/**
 * Three numbers worth knowing, as tiles: press one and it takes its row. The pictures are the
 * landing's own (`public/`), so the section no longer depends on a remote video.
 */
const CARDS: GridItem[] = [
  {
    id: "seconds",
    title: "5 sec",
    subtitle: "From pay to paid. A card payment settles in about five seconds",
    image: "/hero-sky.webp",
  },
  {
    id: "link",
    title: "1 link",
    subtitle: "Is all it takes to hand a card over. They open it, no sign-up",
    image: "/hand-phone.webp",
    fit: "contain",
  },
  {
    id: "outside",
    title: "0",
    subtitle: "Payments a card can make outside the rules you set for it",
    image: "/shield-sky.webp",
    fit: "contain",
  },
];

export function InsightsSection({ id }: { id?: string }) {
  const t = useT();
  return (
    <div id={id} className="scroll-mt-24 rounded-t-[32px] bg-white md:rounded-t-[56px]">
      <div className="mx-auto grid max-w-[1320px] items-center gap-12 px-6 py-20 md:px-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:px-[60px]">
        <div className="flex max-w-[517px] flex-col gap-10">
          <BlurIn>
            <h2 className="font-helvetica-neue text-4xl font-medium leading-[1] tracking-[-0.03em] text-[#00041F] md:text-5xl lg:text-6xl lg:leading-[60px]">
              {t("The short version")}
            </h2>
          </BlurIn>
          <p className="font-helvetica-neue max-w-[361px] text-base text-[#49484F] md:text-lg lg:text-xl">
            {t("Three numbers worth knowing before you sign up")}
          </p>
        </div>

        <FluidExpandingGrid items={CARDS} id="short-version" t={t} />
      </div>

      <CurvedDivider fill="#F4F0ED" />
    </div>
  );
}
