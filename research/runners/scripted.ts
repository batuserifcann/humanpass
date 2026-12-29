import type { Page } from "@playwright/test";
import type { Choice } from "./agent";

export const controllers = ["semantic", "keyboard", "pointer", "reactive"] as const;
export const plan = [
  "consent",
  "begin",
  "code_M42",
  "search",
  "select_M42",
  "color_Mavi",
  "quantity_2",
  "submit",
  "library_A",
  "vote",
  "answer",
];
export function delay(seed: number, index: number) {
  return ((Math.imul(seed + index, 1664525) + 1013904223) >>> 0) % 101;
}
export function scripted(index: number, sum: string): Choice {
  if (!plan[index]) throw new Error("incomplete");
  return {
    action: plan[index],
    value: sum
      ? sum
          .split("+")
          .map(Number)
          .reduce((a, b) => a + b)
      : undefined,
  };
}
export function tools(page: Page) {
  const lab = page.getByRole("main");
  const button = (name: string) => lab.getByRole("button", { name, exact: true });
  return {
    consent: lab.getByRole("checkbox"),
    begin: button("Consent and start"),
    code_M42: lab.getByLabel("Product code"),
    search: button("Search"),
    select_M42: button("M42 · Ruled notebook"),
    color_Mavi: lab.getByLabel("Color"),
    quantity_2: lab.getByLabel("Quantity"),
    submit: button("Submit form"),
    library_A: lab.getByRole("radio", { name: /Library/ }),
    vote: button("Submit vote"),
    answer: lab.getByLabel(/What is/),
  };
}
export async function act(page: Page, choice: Choice, family: string) {
  const nodes = tools(page);
  const key = choice.action as keyof typeof nodes;
  const el = nodes[key];
  if (!Object.hasOwn(nodes, key)) throw new Error("invalid_tool");
  const keyboard = family === "keyboard";
  if (key === "quantity_2") await el.selectOption("2");
  else if (key === "code_M42" || key === "color_Mavi" || key === "answer") {
    // Internal action IDs stay stable; only the on-screen example value is localized.
    const value = key === "answer" ? String(choice.value) : key === "color_Mavi" ? "Blue" : key.split("_")[1];
    if (keyboard) await el.pressSequentially(value);
    else await el.fill(value);
    if (key === "answer") await el.press("Enter");
  } else if (keyboard) await el.press(key === "consent" || key === "library_A" ? "Space" : "Enter");
  else if (family === "pointer") {
    await el.scrollIntoViewIfNeeded();
    const box = await el.boundingBox();
    if (!box) throw new Error("hidden");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  } else await el.click();
}
