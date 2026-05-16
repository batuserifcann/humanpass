declare module "https://cdn.jsdelivr.net/npm/@vladmandic/human/dist/human.esm.js" {
  export const Human: new (config: object) => {
    load: () => Promise<void>;
    detect: (video: HTMLVideoElement) => Promise<unknown>;
  };
}
