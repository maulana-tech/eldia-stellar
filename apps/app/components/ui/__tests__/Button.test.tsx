import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../Button";

test("renders label and fires onClick", async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Get started</Button>);
  const btn = screen.getByRole("button", { name: "Get started" });
  await userEvent.click(btn);
  expect(onClick).toHaveBeenCalledOnce();
});

test("the outline variant is a bordered surface, not a filled one", () => {
  render(<Button variant="outline">Other wallets</Button>);
  expect(screen.getByRole("button", { name: "Other wallets" }).className).toMatch(
    /\bborder\b.*\bbg-card\b/,
  );
});
