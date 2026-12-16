/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./*.html', './assets/js/*.{js,mjs}'],
  // Classes that Plotly and Monaco add to their own DOM at runtime. The old
  // Play CDN generated rules for them, so keep them for identical rendering.
  safelist: [
    'invisible',
    'cursor-crosshair',
    'cursor-e-resize',
    'cursor-ew-resize',
    'cursor-n-resize',
    'cursor-ne-resize',
    'cursor-ns-resize',
    'cursor-nw-resize',
    'cursor-s-resize',
    'cursor-se-resize',
    'cursor-sw-resize',
    'cursor-w-resize',
  ],
  theme: { extend: {} },
  plugins: [],
};
