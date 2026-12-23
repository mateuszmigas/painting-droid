// PNG files are bundled as Data modules (see "rules" in wrangler.jsonc).
declare module "*.png" {
  const content: ArrayBuffer;
  export default content;
}
