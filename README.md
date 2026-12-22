# Tab Customizer 🎨
Change the icon and title of any tab 🔥

download the extension [here](https://chromewebstore.google.com/detail/tabify/dodhmgkanlmnjcniefgkhffdopmhglif).

<img src='./screenshots/Screenshot 2024-03-28 at 13.08.32 copy.jpg' width='440'/>

## Description 👀:
Whether you’re looking to streamline your workflow, add a touch of personality to your browser or simply looking for more privacy 😉, Tab Customizer is the perfect tool 🔨 for you!
Transform your browsing experience with this new Chrome extension for personalizing your tabs! With Tab Customizer, you can effortlessly modify tab titles and icons to match your style or organizational needs. Express yourself uniquely by adding emojis and letters as icons!

### TL: DR
It lets you personalize tab titles and changing icons for emojis, and letters.

<img src='./public/promo.png' width='440'>

## Features
- ✅ Works on Chrome
- ✅ Works on Edge
- ✅ Choose how long it sticks 🔒 — just this tab, this page, or your whole site (page & site survive closing and reopening the browser)
- ✅ Page scope accepts a URL pattern with `*` wildcards, matching URL-encoded and decoded forms alike
- ✅ allow to add emojis or letters as Icons ❤️🔥
- ✅ fast access to native emojis
- ✅ can reset 🎚️ a single tab, or hit **Reset all tabs** to revert everything at once
- ✅ random emoji and title by default
- ✅ never overwrites the page's own favicon address, so it never gets stuck 🔧


### Chrome
You can download the extension [here](https://chromewebstore.google.com/detail/tabify/dodhmgkanlmnjcniefgkhffdopmhglif).
### Edge
You can download the extension [here](https://microsoftedge.microsoft.com/addons/detail/tab-customizer/jkeefkgmgppijnolfnhcghhcdeobmacf).

## Stuck favicon?
If a tab still shows an emoji icon after you reset it — or even after you've uninstalled the extension — that's a known Chrome quirk, not permanent damage to your browser or profile.

**Why it happens:** Chrome keeps its own profile-level favicon cache keyed by page URL, and extensions have no API to evict entries from it. Tab Customizer never changes the address of a page's own icon — it adds its own icon tag and temporarily sets the page's own ones aside, putting them back exactly as they were when you reset. Because the page's real icon address is never overwritten, reloading the page always lets Chrome re-cache the site's real icon.

**Fix it now:**
1. Revisit or reload the affected site. That's usually all it takes.
2. Still stuck? Go to Chrome Settings → Privacy and security → Delete browsing data → check "Cached images and files" → Clear data, then revisit the site. (In Edge: Settings → Privacy, search, and services → Clear browsing data → "Cached images and files".)

**Prevent it next time:** before you uninstall, click **Reset all tabs** in the popup — it restores every tab you customized and clears the extension's saved data.

You never need to delete or recreate your Chrome profile to fix this.


## TODO:
- open native emoji picker
