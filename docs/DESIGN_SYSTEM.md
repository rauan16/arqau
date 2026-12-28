# ARQAU design system

Direction: **Modern Swiss × Orange & White**. White canvas, graphite text, orange as the brand accent, six calm tones for kinds of money, hairlines instead of shadows.

Tokens and component classes live in `app/globals.css`. React helpers live in `components/app/ui.tsx` and `components/app/company/shared.tsx`.

## Scope

The system applies inside `data-ui="app"`: signed-in screens, sign-in, onboarding, `/invite` and `/demo`. Older names such as `--cream`, `--ink` and `rounded-xl` get new values there, so existing classes keep working. The landing page is inside it too (`data-ui="app" data-landing`) and rebuilds the approved layouts of `reference/landing` in code. `Финтех-герой…png` is the hero and sets the language: warm beige, graphite, the orange of the app (`orange-2` for the Demo panel), Manrope 600 with the last words of a headline in italic serif orange, pill buttons with near-black text on orange. `02` to `05` give the sections their composition; `01` is not used. The order is Hero, Problem, Customer Research, Our Solution, Experience, How early pay works, For companies, Access and pricing, FAQ, Final CTA. The four sliders of Our Solution share one month with the What if and the assistant's answers below them. The hero shows three stages joined by arrows: Earned, Safe to spend, What if. They run down on phones and from 1024px, and to the right from 768px. The page uses one photo from `public/landing`, `almaty.webp`, cut out of `05`. The classes are `land-*` at the end of `app/globals.css`. Fraunces has no Cyrillic, so the accent falls back to Georgia in Russian. Customer Research goes from four documented entries to the pilot partners; a survey and its numbers stay out until they are counted. The page says nothing unconfirmed: see `lib/landingFacts.ts`. Its figures and its What if come from the sample month in `lib/sampleMonth.ts`, which repeats `demo_data.py` and the server's rule: change both together. The video of Our Solution is one address, `solutionVideo` in `lib/landingFacts.ts`; without it a real product screen stands in its place, with no play button. A fact set to `null` there is hidden on the published page and shows a dashed note in development. Without a saved choice, sign-in, registration, the first steps and `/invite` open in Russian and every other page in English.

A new full-page layout outside `AppShell` must set `data-ui="app"` on its root element.

## Principles

1. **The figure first.** Show the amount before the controls that change it.
2. **One accent, one meaning.** A filled orange button is the main action. Aim for one per section.
3. **Status is not brand.** Success, warning, danger and info have their own colours and always come with words.
4. **Lines before boxes.** Separate with space, then a hairline, then a panel. Do not put a panel inside a panel.
5. **Numbers align.** Amounts use `numbers` (tabular figures) and align right in tables.
6. **Say what will happen.** Anything that ends, removes or refuses asks once more, in red.

## Colour

| Token | Value | Use | Contrast |
|---|---|---|---|
| `canvas` | `#ffffff` | Page, panels, fields | |
| `cream` | `#f7f7f6` | Quiet area inside a panel | |
| `cream-soft` | `#f1f1ef` | Selected menu item, skeleton | |
| `ink` | `#171717` | Text | 17.9 on white |
| `ink-soft` | `#5a5a58` | Secondary text | 6.9 on white |
| `ink-muted` | `#6b6b69` | Least important text | 5.3 on white |
| `--placeholder` | `#70706d` | Placeholders | 5.0 on white |
| `border` | `#e4e4e2` | Hairlines, panel edges | Decorative |
| `field-border` | `#8c8c89` | Field edges | 3.4 on white |
| `orange` | `#f26722` | Main action, progress, icons | Ink on it: 5.8 |
| `orange-2` | `#ff8a4c` | Hover of the main action | Ink on it: 7.7 |
| `orange-dark` | `#b04010` | Orange text, links, focus ring | 5.9 on white |
| `orange-soft` | `#fbe7da` | Selected option | |

`orange` on white is only 3.1:1. Never use it for normal text: use `orange-dark`. Text on orange is ink, never white.

| Status | Text | Background | Line | Use |
|---|---|---|---|---|
| `success` | `#166534` | `#eef8f1` | `#b9dfc5` | Paid, active, income |
| `warning` | `#7a4b00` | `#fdf5e2` | `#ead7a4` | Waiting for a decision or a reply |
| `danger` | `#b42318` | `#fef3f2` | `#f4c7c3` | Error, rejected, destructive action |
| `info` | `#1f4e79` | `#eff5fb` | `#c3d6e8` | Approved but not paid, neutral notice |

Classes: `text-success`, `bg-success-soft`, `border-success-line`, and the same for the others.

### Tones

`tone-blue`, `tone-amber`, `tone-teal`, `tone-rose`, `tone-green`, `tone-stone`, each with a `-soft` background, tell kinds of money, roles and parts of a sum apart. They fill icons, bars and squares, never text and never a whole panel. Use them through `components/app/tones.tsx`:

- `LeadBlock`: the one filled orange block of a page, for the amount that is free to use. Red when money is short, soft orange when there is no amount. Text on it is ink.
- `PartsBar`: one sum split into its parts. Orange is the part that is free to use.
- `CategoryTile`, `RoleTile`, `IconTile`: a 36px icon in its tone. The category is recognised by its words, an unknown one is stone.

## Typography

Manrope, which covers Latin and Cyrillic. Fraunces has no Cyrillic, so do not use it in the application.

| Class | Size / line | Use |
|---|---|---|
| `text-caption` | 12 / 1.4 | Notes, badges, table heads |
| `text-label` | 13 / 1.45 | Field labels, buttons, messages |
| `text-body` | 14 / 1.55 | Default text |
| `text-lead` | 16 / 1.5 | Introductions, fields on phones |
| `text-title` | 18 / 1.35 | Section titles |
| `text-figure` | 24 / 1.2 | Amounts, page title on phones |
| `text-page` | 32 / 1.15 | Page title |
| `text-display` | 44 / 1.1 | The one main amount of a page |

Weights: 400 text, 500 quiet labels, 600 labels and buttons, 700 titles and amounts. `font-extrabold` equals 700 in the application. Nothing is smaller than 12px. Uppercase labels are not for new screens.

## Space and layout

- Steps: 4, 8, 12, 16, 24, 32, 48. Tailwind `1 2 3 4 6 8 12`.
- Panel padding: 20 on phones, 24 from 640px. Between panels: 20 to 24.
- Widths: 768 for reading and single forms, 1024 for lists, 1440 for dashboards.
- Breakpoints: Tailwind defaults. The menu becomes a drawer below 1024px.
- Sidebar 250px and header 64px; both stay in view.

## Shape

- `rounded-control` 8px: buttons, fields, messages, menu items.
- `rounded-panel` 12px: panels. `rounded-full`: status badges, avatars, progress bars only.
- No shadows on panels or buttons. `shadow-overlay` is for things that float above the page.

## Components

| Component | Use | Notes |
|---|---|---|
| `panel` → `ui-panel` | A group that needs an edge | Utilities such as `p-8` override it |
| `smallPrimary` → `ui-button-primary` | Main action | |
| `smallButton` → `ui-button` | Everything else | |
| `dangerButton` → `ui-button-danger` | Final step of a destructive action | Never the first click |
| `iconButton`, `dangerIconButton` | Small tools in a row | Always with `aria-label`. 32px, 44px on touch |
| `btn-primary`, `btn-secondary` | Larger, stand-alone links and submits | Shared with the landing page |
| `field`, `labelText` | Inputs and selects | The `label` wraps the field |
| `ui-table` | Comparing figures | First column left, the rest right |
| `ui-records` | A register of people, requests or other records | Below 768px each row becomes a block, and cells place themselves with `max-md:` classes. The button `ui-record-name` opens the record; `openRow` lets a mouse click anywhere in the row |
| `Stat` | One labelled figure | |
| `StatusBadge` | State of a record | A dot and a word. Add new states to `TONES` |
| `ErrorNote`, `SuccessNote` | Result of an action | Announced to screen readers |
| `Toast` | Result of an action started from a list or a dialog | Stays until it is closed or the next action. One per page |
| `EmptyNote` | A list with nothing in it | Say what to do next |
| `Skeleton` | First load | |
| `Confirm` | Asks once more, in place | `danger` for ending, removing or refusing |
| `Dialog` → `ui-dialog` | A form or a decision that must be finished or left before going on; otherwise `Confirm` | Native `<dialog>`, 480px, a sheet from the bottom on phones. Escape closes it and focus returns. Buttons go in `ui-dialog-actions`; mark the first field with `data-first` |
| `TaskDialog` | One form or one last question about a record | A `Dialog` with its error, busy state and buttons. A refusal stays in it. Repeat the name and the amount |
| `assistant/*` | Questions and answers | No bubbles: the question is a `text-title` line, the answer is body text, turns are split by hairlines. Every answer ends with who wrote it: AI, or ARQAU without AI and why. Figures in tables and lists come from the server, never from the text |
| `auth/AuthFrame` | Pages outside the application: sign-in, registration, first steps, invitation | Logo, language switch, one column of 420px. An `aside` stands beside it from 1024px; on phones only where the step is about it. No panel around the form |
| `auth/fields` | `TextField` and `PasswordField` | The hint, or what is wrong, stands right below the field. Problems appear after the first attempt. A password can always be shown and is never cut |
| `auth/SafeToSpendLedger` | How safe to spend is counted | In words for a visitor, with the server's figures afterwards. Never with an example amount |
| `auth/WaitlistPage` | `/signup` while registration is closed | Only the title, one sentence, the email, one orange action and the demo as the second, beside the photo of the landing page. No link to sign in. Success is shown only after the server has saved the address |
| `usePersonLabel` | Every name of a person in the company and the profile | In the demo people are called by their role, in the language being read. Real names pass through |
| `KeepLanguageLink` | Links from the landing page to pages that open in Russian first | Keeps the language being read |
| `auth/DemoStart` | The way into the public demo | Two rows, employee and company owner, and one line on the manager view inside. Then what is not real in plain words, the early-pay steps in the aside |
| `learn/*` | ARQAU Practice at `/learn`, `/learn/course`, `/learn/teachers` and `/dashboard/learn` | Uses the look of the landing page (`data-landing`) outside the application. A path (`Path`), battles (`Battle`) and the dragon as the check (`Trial`). One decision on a screen, and it fits a phone without scrolling. After a mistake the learner gets a question and the message comes back. Everything that happens stands in an `Arena`: one colour block (`data-block`), one word as large as the place (`BigWord`, Sofia Sans Extra Condensed) and the figures in front of it. While something is played, the whole page takes the colour of the monster. The figures are clay models written in code with three.js (`learn/world`). Only the first page draws them live (`Show`); everywhere else, without WebGL and with reduced motion, `Creatures` and `Yurt` show pictures from `public/learn`, drawn by `node scripts/render-figures.mjs` after a figure is changed. A monster always has its name in words. The figures must give every recognised mistake its own answer; a test checks it. Prizes: stars for hearts that are left, a part of the `Yurt` for a beaten monster, its ornament for an idea that was right again without a hint. The dragon before the path never says what was right. Large `play-button` controls are for the game only. Learners are addressed as "ты", teachers as "вы". The method is in `docs/LEARNING_METHOD.md` |
| `ProblemPage` | A wrong address (`app/not-found.tsx`) or a page that failed (`app/error.tsx`) | In `AuthFrame`, in both languages, always with a way on |
| `DemoBar` | Above every page of a demo account, never of a real one | Soft orange, the chosen role filled. Role, start over, leave, and on early-pay pages one sentence with the next role. Paying is always called a record, not a transfer |
| `Facts` | Label and value pairs of one record | |
| `ui-segments` | One choice out of two to four | Buttons with `aria-pressed` in a labelled `role="group"` |

### States

| State | Rule |
|---|---|
| Hover | Darker edge on neutral buttons, `orange-2` on the main action. Nothing moves |
| Focus | 2px `orange-dark` ring, 2px away. Never remove it from a control. A region that only the page focuses (`tabIndex={-1}`) has none |
| Disabled | 50% opacity; fields turn grey |
| Busy | Disabled, and the text says so: "Saving…" |
| Touch | At least 44px high on touch screens, 40px otherwise |

## Rules for components that do not exist yet

- **Dropdown menu.** For three or more row actions. `rounded-control`, `border`, `shadow-overlay`, rows of 40px, destructive item last in `danger`. Works with arrow keys and Escape.
- **Sortable table.** `ui-records` or `ui-table` with heads as buttons.
- **Division bar.** One sum split into its parts, as on the dashboard: 16px high, one tone per part, orange only for the part that is free to use. Every part is listed below with its amount, and the amounts add up to the title. The bar itself is `aria-hidden`.
- **Chart.** One orange series on a grey grid, axis labels at 12px, exact values available as text.

## Do not

Gradients, glass, coloured glows, hover lift, emoji icons, a panel around every section, new hex values in components, sizes such as `text-[13.5px]`.
