"use client";

import { clsx } from "clsx";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useT } from "../../i18n";

/*
 * One account, a card for each kind of spender. Each tile is a card the app really issues, and its
 * picture is a fragment of what that card does, drawn here rather than a stock image: the rule it
 * carries and what happened when it was used. Copy is a draft for Lana.
 */

const INK = "#18161B";

function Row({
  left,
  right,
  tone = "ok",
}: {
  left: string;
  right: string;
  tone?: "ok" | "no" | "wait";
}) {
  const dot = tone === "ok" ? "bg-[#7DB8E8]" : tone === "no" ? "bg-[#E07A70]" : "bg-[#E8B95A]";
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg bg-white/[0.06] px-4 py-3 text-sm">
      <span className="flex items-center gap-2 text-white/85">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {left}
      </span>
      <span className="tabular-nums text-white/55">{right}</span>
    </div>
  );
}

/** A small Eldia card face, the same furniture as the app's CardArtwork. */
function MiniCard({
  name,
  rule,
  className = "",
}: {
  name: string;
  rule: string;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "relative aspect-[1.586] w-64 overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#2b2d2b_0%,#17181a_46%,#0b0c0d_100%)] p-5 ring-1 ring-white/10",
        className,
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 256 161"
        className="absolute inset-0 h-full w-full text-white"
      >
        {[40, 62, 84, 106, 128, 150].map((r, i) => (
          <circle
            key={r}
            cx="-8"
            cy="-10"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.14 - i * 0.015}
          />
        ))}
      </svg>
      <span className="absolute left-5 top-5 h-7 w-9 rounded-md bg-[linear-gradient(135deg,#f0ece2,#b6b2a8_45%,#e2ded2)]" />
      <span className="absolute right-5 top-5 text-xs font-semibold text-white/85">Eldia</span>
      <span className="absolute bottom-10 left-5 text-[13px] font-medium text-[#8CCAF7]">
        {rule}
      </span>
      <span className="absolute bottom-4 left-5 text-[11px] font-medium uppercase tracking-[0.06em] text-white/80">
        {name}
      </span>
    </div>
  );
}

function Scene({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("absolute inset-0 flex flex-col gap-3 p-8", className)}>{children}</div>
  );
}

export function BentoCard({
  className = "",
  eyebrow,
  title,
  description,
  graphic,
}: {
  className?: string;
  eyebrow: ReactNode;
  title: ReactNode;
  description: ReactNode;
  graphic?: ReactNode;
}) {
  return (
    <motion.div
      initial="idle"
      whileHover="active"
      variants={{ idle: {}, active: {} }}
      className={clsx(
        "group relative flex flex-col overflow-hidden rounded-lg bg-[#1F1D22] ring-1 ring-white/10",
        className,
      )}
    >
      <motion.div
        className="relative h-[22rem] shrink-0"
        variants={{ idle: { y: 0 }, active: { y: -6 } }}
        transition={{ type: "tween", ease: [0.22, 1, 0.36, 1], duration: 0.4 }}
      >
        {graphic}
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#1F1D22] to-transparent" />
      </motion.div>
      <div className="relative z-20 p-8 pt-2 text-white">
        <p className="text-sm text-[#8CCAF7]">{eyebrow}</p>
        <p className="mt-1 text-2xl/8 font-medium tracking-tight text-white">{title}</p>
        <p className="mt-2 max-w-[600px] text-sm/6 text-white/60">{description}</p>
      </div>
    </motion.div>
  );
}

export default function FUIBentoGridDark({ id }: { id?: string }) {
  const t = useT();
  return (
    <section
      id={id}
      data-nav-light
      className="px-5 py-24 sm:px-10 md:px-14"
      style={{ background: INK }}
    >
      <div className="mx-auto flex max-w-7xl flex-col">
        <h2 className="text-3xl font-light tracking-tight text-white md:text-5xl">
          {t("One account, many cards")}
        </h2>
        <p className="mt-3 max-w-3xl text-2xl/8 font-medium tracking-tight text-white/45">
          {t("A card for each person, or agent, who spends from it. Each with its own rules.")}
        </p>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:mt-16 lg:grid-cols-6">
          <BentoCard
            eyebrow={t("Family")}
            title={t("A card for family abroad")}
            description={t(
              "Send it as a link. It pays the shops you chose, up to the limit you set, and nothing else.",
            )}
            graphic={
              <Scene className="items-center justify-center">
                <MiniCard
                  name={t("Mum")}
                  rule={t("Only at Green Cross Pharmacy")}
                  className="-rotate-6"
                />
                <div className="w-full max-w-sm space-y-2">
                  <Row left="Green Cross Pharmacy" right="4.00" />
                  <Row left={t("Electronics shop")} right={t("Refused")} tone="no" />
                </div>
              </Scene>
            }
            className="max-lg:rounded-t-[2rem] lg:col-span-3 lg:rounded-tl-[2rem]"
          />
          <BentoCard
            eyebrow={t("AI agent")}
            title={t("A card for your agent")}
            description={t(
              "It pays the APIs you allow, one request at a time, and stops when the day's budget is used.",
            )}
            graphic={
              <Scene className="justify-center">
                <div className="space-y-2">
                  <Row left="Data API" right="0.50" />
                  <Row left="Data API" right="0.50" />
                  <Row left="Ledger API" right={t("Not on the card")} tone="no" />
                  <Row left="Data API" right="0.50" />
                  <Row left="Data API" right={t("Budget used")} tone="no" />
                </div>
              </Scene>
            }
            className="lg:col-span-3 lg:rounded-tr-[2rem]"
          />
          <BentoCard
            eyebrow={t("Staff")}
            title={t("Larger payments wait for you")}
            description={t(
              "Under the amount you set, the card pays. Over it, the payment waits for your approval.",
            )}
            graphic={
              <Scene className="justify-center">
                <div className="rounded-xl bg-white/[0.06] p-5">
                  <p className="text-sm text-white/55">{t("Staff card asks")}</p>
                  <p className="mt-1 text-3xl font-light tabular-nums text-white">120.00 USDC</p>
                  <p className="mt-1 text-sm text-white/55">{t("to a supplier")}</p>
                  <div className="mt-5 flex gap-2">
                    <span className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-[#18161B]">
                      {t("Approve")}
                    </span>
                    <span className="rounded-lg bg-white/10 px-4 py-2 text-sm text-white/80">
                      {t("Decline")}
                    </span>
                  </div>
                </div>
              </Scene>
            }
            className="lg:col-span-2 lg:rounded-bl-[2rem]"
          />
          <BentoCard
            eyebrow={t("Pockets")}
            title={t("A card with its own balance")}
            description={t(
              "Move an amount into a pocket. The card in it spends that, whatever its limit says.",
            )}
            graphic={
              <Scene className="justify-center">
                <div className="rounded-xl bg-white/[0.06] p-5">
                  <p className="text-sm text-white/55">{t("Trip pocket")}</p>
                  <p className="mt-1 text-3xl font-light tabular-nums text-white">
                    {t("30.00 of 50.00")}
                  </p>
                  <div className="mt-5 h-2 w-full rounded-full bg-white/10">
                    <div className="h-full w-3/5 rounded-full bg-[#8CCAF7]" />
                  </div>
                  <p className="mt-3 text-sm text-white/55">
                    {t("The main account is not touched")}
                  </p>
                </div>
              </Scene>
            }
            className="lg:col-span-2"
          />
          <BentoCard
            eyebrow={t("Subscriptions")}
            title={t("Charged once a period")}
            description={t(
              "A service can take its price once each period. A second charge in the same period is refused.",
            )}
            graphic={
              <Scene className="justify-center">
                <div className="space-y-2">
                  <Row left={t("1 Dec")} right="9.00" />
                  <Row left={t("1 Dec, again")} right={t("Refused")} tone="no" />
                  <Row left={t("1 Jan")} right="9.00" />
                </div>
              </Scene>
            }
            className="max-lg:rounded-b-[2rem] lg:col-span-2 lg:rounded-br-[2rem]"
          />
        </div>
      </div>
    </section>
  );
}
