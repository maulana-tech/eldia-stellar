import { render, screen, waitFor } from "@testing-library/react";
import { StatStrip } from "../StatStrip";

/**
 * The summary band. Its whole job is to state the account in four readings, so the thing worth
 * pinning is what it does when a reading is missing: a dash, never a zero. "0.00 USDC" in a tile
 * is a claim about someone's money, and an unread contract has not established it.
 */

test("a null value prints a dash rather than a zero", () => {
  render(
    <StatStrip
      stats={[
        { label: "Left", value: null },
        { label: "Balance", value: "0.00 USDC" },
      ]}
    />,
  );

  expect(screen.getByText("—")).toBeInTheDocument();
  // The zero beside it is a real reading and stays one.
  expect(screen.getByText("0.00")).toBeInTheDocument();
  expect(screen.getByText("USDC")).toBeInTheDocument();
});

test("withholds every figure while the first read is outstanding", () => {
  render(<StatStrip loading stats={[{ label: "Left", value: "33.00 USDC" }]} />);

  expect(screen.getByText("Left")).toBeInTheDocument();
  expect(screen.queryByText("33.00")).toBeNull();
});

test("carries the hint and the negative tone an owed balance needs", () => {
  render(
    <StatStrip
      stats={[
        {
          label: "Balance",
          value: "1.00 USDC",
          tone: "neg",
          hint: "More than the account holds",
        },
      ]}
    />,
  );

  expect(screen.getByText("1.00").closest(".text-neg")).not.toBeNull();
  expect(screen.getByText("More than the account holds")).toBeInTheDocument();
});

test("a figure that changes is read out whole while it moves, then settles on the new one", async () => {
  const { rerender } = render(<StatStrip stats={[{ label: "Left", value: "5.00 USDC" }]} />);
  expect(screen.getByText("5.00")).toBeInTheDocument();
  rerender(<StatStrip stats={[{ label: "Left", value: "4.50 USDC" }]} />);
  // During the wave the characters are hidden from assistive tech; the new figure is read whole.
  expect(await screen.findByText("4.50")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText("4.50")).not.toHaveClass("sr-only"), {
    timeout: 2000,
  });
  expect(screen.queryByText("5.00")).toBeNull();
});
