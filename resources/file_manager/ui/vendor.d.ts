declare module "*vendor/xterm.mjs" {
  export class Terminal {
    [key: string]: any;
    constructor(opts?: any);
  }
}

declare module "*vendor/addon-fit.mjs" {
  export class FitAddon {
    [key: string]: any;
    constructor();
  }
}
