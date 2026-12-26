# TokyoDrift

The website of Tokyo Drift, a Japanese restaurant in Attavar, Mangaluru.

```
npm install
npm run dev      # http://localhost:5190
npm run build    # writes dist/
```

- **Menu and prices:** edit `DISHES` at the top of `src/menu.js`.
- **After adding Japanese text:** run `npm run fonts`, which picks the font files the page needs.
- **Food pictures:** `public/stills` holds renders of the 3D dishes. With `npm run dev` running, open `/tools/bake.html` and call `bake('gyoza')` in the console to retake one.
