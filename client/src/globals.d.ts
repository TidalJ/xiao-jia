declare module "*.css";
declare module "*.mp3" {
  const url: string;
  export default url;
}

interface Window {
  museShopping?: {
    bindProduct: (element: HTMLElement, product: Record<string, unknown>) => void;
  };
}
