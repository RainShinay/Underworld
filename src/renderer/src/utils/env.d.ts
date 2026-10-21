/// <reference types="vite/client" />

declare module '*.png' {
  const src: string
  export default src
}
declare module '*.svg' {
  const src: string
  export default src
}
declare module '*.css' {
  const src: string
  export default src
}

declare const __BUILD_ID__: string