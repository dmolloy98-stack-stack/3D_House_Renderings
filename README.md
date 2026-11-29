# 3D House Renderings

Interactive 3D walkthroughs of residential design concepts, published with GitHub Pages.

**View the site:** https://dmolloy98-stack-stack.github.io/3D_House_Renderings/

## Direct links

- **Avenida San Carlos Walkthrough:** https://dmolloy98-stack-stack.github.io/3D_House_Renderings/avenida-san-carlos-walkthrough/
- **Avenida San Carlos Photo Tour:** https://dmolloy98-stack-stack.github.io/3D_House_Renderings/avenida-san-carlos-walkthrough/higgsfield/
- **Avenida San Carlos Walkthrough · Enhanced:** https://dmolloy98-stack-stack.github.io/3D_House_Renderings/avenida-san-carlos-walkthrough/higgsfield-3d/

Each walkthrough has a **Share link** button in its top-right controls, and the site home page has a **Copy link** button next to each project. Both make it easy to send a link by text.

## About

Each project is a browser-based 3D model you can explore on a laptop, tablet or phone. Walk through the rooms, switch to a dollhouse view, change the time of day, and compare design options where a project offers them. Nothing needs to be installed and no account is required to view a project.

## Repository layout

Each project lives in its own folder with an `index.html` inside it:

```
index.html              <- home page listing every project
avenida-san-carlos-walkthrough/   <- one project
  index.html
  app.js, plan.js, build.js, furnish.js, tex.js
  higgsfield/                     <- photo tour of the same house (its own link)
  higgsfield-3d/                  <- enhanced 3D walkthrough: photoreal finishes, plant models, photos projected at photo spots
    index.html, spots/, rooms/, clips/
```

## Adding a new project

1. Create a new folder, for example `new-project-name/`, and put the project's `index.html` and its other files inside.
2. Add a card for it in the root `index.html` (a comment shows where).
3. Commit to `main`. The site updates in a minute or two.

Keep each project self-contained within its own folder and use relative file paths. Libraries load from public CDNs.

## Notice: proprietary materials

All content in this repository, including renderings, 3D models, floor plans, layouts, finishes, selections, images, text and related materials, is proprietary and is the property of its respective owners. All rights are reserved.

- This material is provided for viewing and reference only. No license or other right is granted to copy, reproduce, download, redistribute, publish, modify, create derivative works from, or use it for any commercial purpose without the prior written permission of the rightful owner.
- Being publicly visible does not mean the material is free to use. Names, brands, products and trademarks referenced belong to their respective owners.
- Renderings are conceptual and for illustration only. They are not construction documents, and dimensions, finishes, products and layouts are subject to change. Do not use them for permitting, pricing or construction.
- Everything is provided "as is," without warranties of any kind, express or implied.

If you believe any material here is shown in error or should be removed, please contact the repository owner.
