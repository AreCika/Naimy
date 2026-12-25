# Naimy Faqihah, portfolio

The portfolio of Naimy Faqihah, who studies interactive media at Universiti Teknikal Malaysia Melaka (UTeM). The home page has the work, results, places, about, skills and contact sections. There are also four case studies and a Playground page. It is a static site made with Astro, Tailwind CSS and Motion, and Netlify publishes the main branch at https://naimy.netlify.app.

## Run it

You need Node 22.23.4 or newer.

```
npm install
npm run dev      # work on the site at http://localhost:4321
npm run build    # write the finished site to dist/
npm test         # build the site and test it in Chromium, Firefox and WebKit
```

Before the first test run, install the test browsers with `npx playwright install chromium firefox webkit`.

## View it with Live Server

1. Run `npm run live`. It rebuilds `dist/` each time you save a file.
2. In VS Code, install the Live Server extension and click **Go Live**. The project settings already point it at `dist/`.

## Saved designs

| Tag | Design |
| --- | --- |
| `design-1` | First design, black and white. Its layout is based on ["Portfolio Website Sample" by Feyza Okumus](https://www.figma.com/community/file/829474905036527548), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and adapted. |
| `design-2` | Metal design with the lift, the one on the site now |

To look at a saved design, run `git checkout design-1`, then `npm install` and `npm run dev`. `git checkout main` brings you back. The branch `design-1-saved` holds the same design, and nobody works on it.
