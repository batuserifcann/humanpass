type ExtraCase = {
  profile: "mouse" | "keyboard" | "pen" | "mouseKeys" | "touch" | "touchKeys";
  repeat: number;
  mobile: boolean;
  delay: number;
};

const profiles = [
  ["mouse", false],
  ["keyboard", false],
  ["pen", false],
  ["mouseKeys", false],
  ["touch", true],
  ["touchKeys", true],
] as const;
const delays = [25, 50, 100, 160, 250] as const;

export const extraCases: ExtraCase[] = profiles.flatMap(([profile, mobile]) =>
  delays.map((delay, index) => ({ profile, repeat: index + 1, mobile, delay }))
);
