# TimeCapsule – Letters to My Future Self

A quiet, minimal web app where you can write letters to your future self, seal them with a chosen future opening date, and unfold them when the day arrives.

## Features

- **Home Page** — Welcome hero with live saved capsule counts (total, waiting, and ready to open) and a quick button to create your first capsule.
- **Create Time Capsule** — Write a letter with a title, message, future opening date (past dates and today are prevented), and an optional mood tag. All inputs are validated inline before saving.
- **My Time Capsules** — Envelope-inspired cards displaying title, mood (if chosen), creation date, opening date, and a live countdown timer (`days : hours : minutes : seconds`) for locked letters.
- **Automatic Unlocking** — The **Open Letter** button appears automatically once the opening date arrives at local midnight.
- **Letter Reveal** — Smooth envelope-opening animation that unveils your saved message alongside its creation and opening dates, with a replay option.
- **Search & Filter** — Search saved letters by title, mood, or date (and message text once unlocked) and filter between **All**, **Locked**, and **Unlocked**.
- **Delete with Confirmation** — Remove any capsule safely via an accessible confirmation dialog.
- **Empty States** — Dedicated empty views when no capsules exist yet or when search/filter criteria match nothing.
- **Persistent LocalStorage** — Everything stays saved in your browser after refreshing or closing the page. No backend, accounts, or sample letters are used.

## Technologies Used

- **HTML5**
- **CSS3** (responsive layout, custom properties, envelope animations, `prefers-reduced-motion` support)
- **Vanilla JavaScript** (ES6+, hash routing, live countdowns, DOM-safe rendering)
- **LocalStorage**

## Folder Structure

```text
TimeCapsule/
├── index.html      # Main HTML layout and views
├── css/
│   └── style.css   # Lavender, cream & white design system
├── js/
│   └── app.js      # State management, validation, countdowns & LocalStorage
└── README.md       # Project documentation
```

## How to Run

No installation or backend setup is needed:

1. **Direct Open**: Double-click `TimeCapsule/index.html` to open it in any modern web browser.
2. **VS Code Live Server**: Open the `TimeCapsule` folder in VS Code, right-click `index.html`, and select **Open with Live Server**.

## Privacy Note

All letters are stored strictly inside your browser's `localStorage` under the key `timecapsule_letters_v1`. Clearing browser site data or switching browsers/devices will not carry your saved capsules over. Opening dates are checked against your device's local date and time.
