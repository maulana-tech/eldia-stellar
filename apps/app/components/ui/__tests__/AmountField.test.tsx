import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { vi } from "vitest";
import { cleanAmount, Keypad } from "../Keypad";

// At desktop width the pad becomes a field. jsdom has no width, so the hook is told.
vi.mock("../../../hooks/useIsDesktop", () => ({ useIsDesktop: () => true }));

function Harness({ onValue }: { onValue?: (v: string) => void }) {
  const [v, setV] = useState("0");
  return (
    <>
      <Keypad
        value={v}
        onChange={(next) => {
          setV(next);
          onValue?.(next);
        }}
        symbol=""
        unit="USDC"
        hint="11.00 USDC in your account"
        onQuick={() => setV("11")}
      />
      <output data-testid="value">{v}</output>
    </>
  );
}

test("on desktop the amount is a field, with no number pad", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  expect(screen.queryByRole("button", { name: "1" })).toBeNull();
  const field = screen.getByLabelText("Amount");
  expect(field).toHaveFocus();
  await user.type(field, "12,5");
  expect(screen.getByTestId("value")).toHaveTextContent("12.5");
  expect(screen.getByText("USDC")).toBeInTheDocument();
  expect(screen.getByText("11.00 USDC in your account")).toBeInTheDocument();
});

test("Max still fills the field", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Max" }));
  expect(screen.getByLabelText("Amount")).toHaveValue("11");
});

test("a keystroke in the field types once, not again through the window", async () => {
  const user = userEvent.setup();
  const onValue = vi.fn();
  render(<Harness onValue={onValue} />);
  await user.type(screen.getByLabelText("Amount"), "3");
  expect(onValue).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("value")).toHaveTextContent(/^3$/);
});

test("what a typed string becomes as an amount", () => {
  expect(cleanAmount("")).toBe("0");
  expect(cleanAmount("007")).toBe("7");
  expect(cleanAmount("0.5")).toBe("0.5");
  expect(cleanAmount(".5")).toBe("0.5");
  expect(cleanAmount("1,5")).toBe("1.5");
  expect(cleanAmount("1.2.3")).toBe("1.23");
  expect(cleanAmount("12.")).toBe("12.");
  expect(cleanAmount("1 000 USDC")).toBe("1000");
  expect(cleanAmount("0.123456789")).toBe("0.1234567");
});
