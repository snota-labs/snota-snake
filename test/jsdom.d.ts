// Minimal typings for the part of jsdom the harness uses, so the test suite
// needs no @types/jsdom (and with it @types/node) as an extra dependency.
declare module "jsdom" {
  export class VirtualConsole {
    on(event: "jsdomError", listener: (error: Error) => void): this;
  }

  export interface ConstructorOptions {
    url?: string;
    runScripts?: "dangerously" | "outside-only";
    virtualConsole?: VirtualConsole;
  }

  export class JSDOM {
    constructor(html?: string, options?: ConstructorOptions);
    readonly window: Window & typeof globalThis;
  }
}
