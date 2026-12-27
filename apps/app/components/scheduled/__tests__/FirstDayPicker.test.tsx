import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FirstDayPicker, startOfDay } from "../FirstDayPicker";

/** The first day of a standing order: no day before today, and the days it pays again marked. */

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 14, 0));
});
afterEach(() => vi.useRealTimers());

const WEEK = 604_800;

test("a day before today cannot be chosen; today is the first payment by default", async () => {
  render(<FirstDayPicker value={null} onChange={() => {}} periodSecs={WEEK} />);
  expect(await screen.findByRole("button", { name: /Wed 9 Dec/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: /Thu 10 Dec, today/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("a later day is handed up as its midnight, and every week after it is marked", async () => {
  const onChange = vi.fn();
  const first = startOfDay(new Date(2026, 11, 12).getTime());
  const { rerender } = render(
    <FirstDayPicker value={null} onChange={onChange} periodSecs={WEEK} />,
  );
  await userEvent.click(await screen.findByRole("button", { name: /Sat 12 Dec/ }));
  expect(onChange).toHaveBeenCalledWith(first);
  rerender(<FirstDayPicker value={first} onChange={onChange} periodSecs={WEEK} />);
  expect(screen.getByRole("button", { name: /Sat 19 Dec, paid again/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Sat 26 Dec, paid again/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Sun 20 Dec, paid again/ })).toBeNull();
});
