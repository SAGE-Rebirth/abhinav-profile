# Content

## Approve a new project

Every morning a workflow looks for public repositories it hasn't seen and opens an issue for each, titled "Approve project: name".

- Add the label `approved` to publish it. Add `devops`, `cloud` or `ai` first to choose its fields. Otherwise they are guessed from the repository's topics.
- Add the label `held` to keep it off.

Only the repository owner's label counts. From a terminal, the same decision is:

```bash
make approve REPO=my-project DOMAINS=devops,cloud TITLE="My project"
```

## Bring in a repository that was held back

`src/data/held.json` lists repositories already reviewed and left out. These include the Unity and VR work, practice projects, and repositories without a description. `make approve REPO=name` moves one onto the site.

## Edit a project

Each file in `src/data/projects/` has four fields, and a fifth you can add:

- `repo`: the exact GitHub name
- `title`: shown on the building
- `domains`: the first decides the building's street, and all of them decide which pages list it
- `tools`: up to 8. Spell them the same way across projects, because shared names create the links
- `district` (optional): `devops`, `cloud`, `agents`, `vision` or `edge`, to choose another street

The description comes from GitHub. Change it there and it updates with the next daily build.

## Remove a project

Delete its file in `src/data/projects/`, add the name to `src/data/held.json`, and run `make sync`.

## Text and contact

- Domain page text: `src/lib/domains.ts`
- Form questions: `src/pages/work-with-me.astro`
- Badges: `src/data/badges.json`
- Sending messages: the form posts through [FormSubmit](https://formsubmit.co), which emails each message to the owner. Its random code for the inbox goes in an Actions variable named `PUBLIC_FORM_ID`, so the address itself never appears on the site. Without it, the form writes the message for the visitor to copy or send on LinkedIn.
- Contact email: in the repository's settings, add an Actions variable named `PUBLIC_CONTACT_EMAIL`. It becomes public. It adds an "Open in email" button.
