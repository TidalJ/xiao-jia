declare module "*.css";
declare module "*.mp3" {
  const url: string;
  export default url;
}
/** generated models as text (base64), see docs/ai/add-model.md */
declare module "*.glb.txt" {
  const data: string;
  export default data;
}
/** studio PBR & artwork textures bundled as base64 WebP data URLs */
declare module "*.webp.txt" {
  const data: string;
  export default data;
}

interface Window {
  museShopping?: {
    bindProduct: (element: HTMLElement, product: Record<string, unknown>) => void;
  };
}
