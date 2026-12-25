import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { desktopTarget, PANEL_ROUTES, rendersOnDesktop } from "../desktopRoutes";

/** Every `page.tsx` under `app/(flow)`, as a path, with a dynamic segment filled in. */
function flowRoutes(
  dir = join(__dirname, "..", "..", "..", "app", "(flow)"),
  prefix = "",
): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (!statSync(full).isDirectory()) continue;
    if (name === "__tests__") continue;
    const segment = name.startsWith("[") ? "7" : name;
    const path = `${prefix}/${segment}`;
    if (readdirSync(full).includes("page.tsx")) out.push(path);
    out.push(...flowRoutes(full, path));
  }
  return out;
}

const routes = flowRoutes();

test("the walk found the flow screens", () => {
  expect(routes).toEqual(
    expect.arrayContaining(["/send", "/deposit", "/transactions", "/cards/new", "/cards/7"]),
  );
});

test.each(routes)("%s renders or has a drawer, never falls through to Home", (path) => {
  expect(rendersOnDesktop(path) || PANEL_ROUTES.some((r) => r.match(path))).toBe(true);
});

test("a typed URL that matches nothing still lands somewhere", () => {
  expect(desktopTarget("/nope")).toBe("/home");
});
