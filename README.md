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
- ✅ Persist after refreshing 🔄 or navigating to a new website 
- ✅ allow to add emojis or letters as Icons ❤️🔥
- ✅ fast access to native emojis
- ✅ can reset 🎚️
- ✅ random emoji and title by default


### Chrome
You can download the extension [here](https://chromewebstore.google.com/detail/tabify/dodhmgkanlmnjcniefgkhffdopmhglif).
### Edge
You can download the extension [here](https://microsoftedge.microsoft.com/addons/detail/tab-customizer/jkeefkgmgppijnolfnhcghhcdeobmacf).

## Stuck favicon?
If a tab still shows an emoji icon after you reset it — or even after you've uninstalled the extension — that's a known Chrome quirk, not permanent damage to your browser or profile.

**Why it happens:** Chrome keeps its own profile-level favicon cache keyed by page URL, and extensions have no API to evict entries from it. The current version of Tab Customizer never touches a page's own favicon `<link>` tags — it only adds a separate one of its own — so reloading the page lets Chrome re-cache the site's real icon.

**Fix it now:**
1. Revisit or reload the affected site. That's usually all it takes.
2. Still stuck? Go to Chrome Settings → Privacy and security → Delete browsing data → check "Cached images and files" → Clear data, then revisit the site.

**Prevent it next time:** before you uninstall, click **Restore all tabs** in the popup — it restores every tab you customized and clears the extension's saved data.

You never need to delete or recreate your Chrome profile to fix this.


## TODO:
- open native emoji picker
