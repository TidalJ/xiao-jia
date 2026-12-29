/* Just enough of a page for the 3D modules to build without a browser. */
const grad = { addColorStop() {} };
const ctx2d = (canvas: any) => new Proxy({ canvas }, {
  get(t: any, k) {
    if (k in t) return t[k];
    if (k === "measureText") return (s: string) => ({ width: String(s).length * 20, actualBoundingBoxAscent: 20, actualBoundingBoxDescent: 5 });
    if (k === "getImageData" || k === "createImageData") return (_a: number, _b: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w, height: h });
    if (typeof k === "string" && /^create.*(Gradient|Pattern)$/.test(k)) return () => grad;
    return () => undefined;
  },
  set(t: any, k, v) { t[k] = v; return true; },
});
const el = (tag: string): any => {
  const e: any = { tagName: tag.toUpperCase(), style: {}, dataset: {}, width: 300, height: 150, children: [], addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {}, setAttribute() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 700 }) };
  let c: any;
  e.getContext = (kind: string) => (kind === "2d" ? (c ??= ctx2d(e)) : null);
  return e;
};
const g = globalThis as any;
g.document ??= { createElement: el, createElementNS: (_: string, t: string) => el(t), documentElement: el("html"), body: el("body"), addEventListener() {}, removeEventListener() {}, hidden: false, fonts: { ready: Promise.resolve(), load: async () => [] } };
g.window ??= g; g.addEventListener ??= () => {}; g.removeEventListener ??= () => {};
g.location ??= { search: "", href: "http://x/", hash: "" };
g.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
g.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
g.Path2D ??= class { addPath() {} moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} quadraticCurveTo() {} bezierCurveTo() {} ellipse() {} roundRect() {} };
g.Image ??= class { addEventListener() {} };
g.requestAnimationFrame ??= (f: any) => setTimeout(() => f(performance.now()), 16);
g.cancelAnimationFrame ??= clearTimeout;
g.devicePixelRatio ??= 1;
export {};
