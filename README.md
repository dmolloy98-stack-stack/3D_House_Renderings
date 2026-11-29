# 3D House Renderings

Interactive 3D walkthroughs, published with GitHub Pages.

Live site: https://dmolloy98-stack-stack.github.io/3D_House_Renderings/

## Layout

Each project lives in its own folder with an `index.html` inside it:

```
index.html              <- home page listing every project
avenida-residence/      <- one project
  index.html
  app.js, plan.js, build.js, furnish.js, tex.js
```

## Adding a new project

1. Create a new folder, for example `new-project-name/`, and put the project's `index.html` and its other files inside.
2. Add a card for it in the root `index.html` (there's a comment showing where).
3. Commit to `main`. The site updates in a minute or two.

Projects load their libraries from public CDNs, so keep each project self-contained within its own folder and use relative file paths.
