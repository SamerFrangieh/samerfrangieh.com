# samerfrangieh.com

Static site served by GitHub Pages from `main`. No build step.

- Preview: `python -m http.server 8080`, then open http://localhost:8080
- Contact form: set the `access_key` value in `index.html` to a [Web3Forms](https://web3forms.com) key.
- `assets/vendor/three.min.js` is three.js 0.188.0, bundled with only the classes `assets/js/scene.js` imports.
- After changing `style.css`, `main.js` or `scene.js`, raise the `?v=` number wherever that file is linked, so browsers fetch the new copy.
