# Pages

The three pages YoLeo opens, the popup, the side panel and the Manager, and the app layout they share: how a page starts, which section it shows, how a section plugs into it, and the cloud's status. Ticket: [#333](https://github.com/AlbertoHdezCerezo/yoleo/issues/333). The boards are Dp01 (popup), Ds01 (side panel) and Dm01 (Manager); the frames are PanelFrame and ManagerPage ([components.md](components.md)).

```
src/popup/, src/side_panel/, src/manager/   index.html, scripts.js and styles.css of each page
src/page/
  start_page.js                        startPage({ surface, sender }): the logger, the vault, the context, the components, the layout
  sections.js                          SECTION_COMPONENTS: the component of each section
src/components/layout/
  app_layout_controller.js             Layout.AppLayout: the frame, drawn once, and the current section in it
  section_controller.js                Layout.Section: what every section draws, its header, pinned block, banner and content
src/app/pages/section_address.js       SectionAddress: the section and item a page is at, its hash
src/app/managers/pages/open_manager_manager.js  Pages.OpenManager, docs/design/managers.md
```

`src/page/` is not under `src/components/`: the section file imports the sections, and the sections import the layout namespace, so keeping it outside avoids an import cycle. It is not `src/pages/` or `src/scripts/` either, which Extension.js reads as special folders.

## The pages

| Page | Source | Manifest key | Built at | `sender` | Body |
|---|---|---|---|---|---|
| Popup | `src/popup/` | `action` (Chrome), `browser_action` (Firefox) | `action/index.html` | `'popup'` | 480×600 (decision 1) |
| Side panel | `src/side_panel/` | `side_panel` and the `sidePanel` permission (Chrome), `sidebar_action` (Firefox) | `sidebar/index.html` | `'sidePanel'` | the panel's height |
| Manager | `src/manager/` | `options_ui`, `open_in_tab` | `options/index.html` | `'manager'` | the tab's height |

Extension.js names each built page's folder after its manifest key, not after its source folder, so `sender.js` knows the pages by their built paths (`PAGES`), and `test/manifest.test.js` checks both builds give those. The Manager is the options page: the page for YoLeo's settings, opened in a tab, and a page Extension.js bundles because the manifest names it.

Each `index.html` sets `lang="en"`, the title "YoLeo", the body's size and the page's colours (`tw:bg-page tw:text-ink`); its `styles.css` imports `../styles/yoleo.css`. Its `scripts.js` imports the fonts and the styles and calls `startPage` with its surface and sender:

```js
// src/side_panel/scripts.js (the popup's and the Manager's differ only in these two words)
startPage({ surface: 'sidePanel', sender: 'sidePanel' })
```

**`startPage`** starts, in order:

1. a `Logger` keeping its logs in memory (`MemoryLogStore`), as the background does until the logs view decides where they go; its context names the page only ([SE-5](../requirements/non-functional-requirements.md#se-5));
2. the vault the page managers read (`BaseModel.useDatabase`), the background's database, which the page shares ([managers.md](managers.md#managers-that-run-in-the-page));
3. the page's application context, a `MessageClient` with the page's sender, provided to the body ([messaging.md](messaging.md#application-context)), before any component connects;
4. the components, registered with one Stimulus application;
5. the app layout, rendered into the body, on the section and item the page's address names (`SectionAddress.current()`), with the manifest's version.

## The layout

`Layout.AppLayout` is what every page shows: the page's frame, drawn once, and the current section inside it. It knows the current section, its item and the cloud's state. It adds no box of its own (`display: contents`): the frame fills the body.

- **The frame** is PanelFrame in the popup and the side panel (the NavRail on the left, the section in `main`, the footer) and ManagerPage in the Manager (the TopBar, the section in a centred `main`, the footer). It never changes when the user switches sections: only the section inside `main` does, so the rail's or the top bar's link keeps the focus.
- **The section** is a component of its own, from the section file. It draws a `Layout.Section`: its header, the pinned block (side panel only), the banner and its content.

```js
Layout.AppLayout.render({
  surface: 'manager',                                 // popup (default) · sidePanel · manager
  values: { section: 'documents', currentItemId: 'd12', version: '1.0.0' },
  props: { sections: SECTION_COMPONENTS }
})
```

| Option | Kind | Notes |
|---|---|---|
| `surface` | variant | `popup`, `sidePanel`, `manager`: the page it is drawn in. The popup and the side panel get the NavRail; the Manager the TopBar. |
| `section` | value | One of the sections below; `new-download` unless given. `startPage` gives `SectionAddress.current().sectionShownOn(surface)`: `new-download` for none, an unknown one, or `profile` and `pairing` outside the Manager. |
| `currentItemId` | value | The item open in the section, whose detail it shows: `d12` at `#documents/d12`, empty for none. It matches ListItem's `current`, the row whose detail is open, not select mode's `selected`. |
| `cloudState` | value | The layout's own: `checking` at first, then what the check finds. |
| `version` | value | Required: the manifest's, for the footer. |
| `sections` | prop | The section file's map. A prop, so the layout's module never imports the sections. |

### The sections

A page's address is its hash: `#downloads`, and `#documents/d12` with an item open. `SectionAddress` reads and writes it (`section`, `currentItemId`, `isShownOn(surface)`, `visit()`, `replace()`), so nothing else touches the hash.

| Section | Where | Name | Icon |
|---|---|---|---|
| `new-download` | rail and top bar | New download | `plus` |
| `downloads` | rail and top bar | Downloads | `list` |
| `documents` | rail and top bar | Documents | `file` |
| `notices` | rail and top bar | Notices | `bell` |
| `configurations` | rail and top bar | Configurations | `sliders` |
| `profile` | the Manager, behind the avatar | Profile and preferences | — |
| `pairing` | the Manager: the set-up wizard | Set up | — |

The rail and the top bar show no counts yet: the Downloads and Notices sections add them, once they have a count to show.

### Switching sections

Every switch changes the page's address, and the layout follows the address; nothing else switches it.

- **The rail and the top bar.** Their items are links to the section's address, current on the layout's `section` (`aria-current="page"`). Following one changes the hash; the window's `hashchange` calls `showAddressedSection`, which sets `section` and `currentItemId` from `SectionAddress.current()`. An address naming a section the page doesn't show, or the one already shown, changes nothing; an empty one is New download. Back and Forward in the Manager's tab work the same way.
- **A section's `navigate { section, currentItemId }`.** The layout visits that address, then follows it as above. In the popup and the side panel, a section only the Manager shows (`profile`, `pairing`) calls `Pages.OpenManager` instead, and the popup closes (`window.close()`), since the Manager is in front.
- **The avatar's `openProfile`.** The Manager shows the profile; the popup and the side panel open the Manager on it.
- **Focus.** The frame stays, so a switch from the rail or the top bar leaves the focus on the link pressed. After a section's `navigate`, whose control is gone with it, the focus moves to the new section's `<h1>` (SectionHeader's title, `tabindex="-1"`). The avatar stays, and so does the focus.
- **Titles.** The popup and the side panel are titled "YoLeo"; the Manager "<Section> · YoLeo", following the section, so the tab and screen readers say where the user is.

Only the current section is mounted: switching away disconnects its component, and its state goes with it. What must survive a switch goes in the address, as the open item does.

### The cloud's status

When it connects, and when the CloudStatusIndicator is pressed, the layout sets `checking` at once ([PE-1](../requirements/non-functional-requirements.md#pe-1)) and calls `Managers.Cloud.ConnectivityCheck.call()` ([managers.md](managers.md#the-cloud-and-folders-managers)), a page manager: `connected`, `notConnected` or `noAccess`. A `CloudError` it throws (a `ProtocolError`, [SH-8](../requirements/functional-requirements.md#sh-8)) shows `notConnected`; any other error shows `notConnected` too, and goes to Stimulus's error handler. The layout also follows `CloudStatusChanged`, which the Account managers publish from another page. It passes the state, with its words, to the CloudStatusIndicator and to the section, whose banner or note says it ([UC45](../requirements/use-cases.md#uc45)).

| State | The indicator's label |
|---|---|
| `checking` | Checking the reMarkable cloud… |
| `connected` | reMarkable cloud: connected |
| `notConnected` | reMarkable cloud: not connected |
| `noAccess` | reMarkable cloud: no access |

### Set-up first

In the Manager, the layout calls `Managers.Profile.Show.call()` when it connects: with no account, it switches to `pairing`, the wizard ([UC1](../requirements/use-cases.md#uc1)), replacing the address, so Back doesn't return to the section it was opened on. The popup and the side panel keep their sections: each section shows its "Set up YoLeo first" state, and its "Set up YoLeo" is `navigate` to `pairing`, which opens the Manager on the wizard.

## The section file

`src/page/sections.js` says which component draws which section. Each section's ticket adds its line:

```js
import NoticesSection from '../components/notices/notices_section_controller.js'

export const SECTION_COMPONENTS = Object.freeze({
  notices: NoticesSection
})
```

A section with no component yet shows a `Section` with its header, titled with the section's name, and nothing under it: no placeholder words that a section replaces later.

## The sections' contract

The layout renders the current section's component inside the frame's `main`:

```js
SectionComponent.render({                // the section file's component for the current section
  surface: this.surface,
  values: { cloudState: this.cloudState, currentItemId: this.currentItemId },
  actions: { navigate: this.boundMethodToChildComponent('navigate') }
})
```

Every section declares the same options, and draws a `Layout.Section`, filling its `header`, `pinned`, `banner` and content itself. It never draws the frame: the rail, the top bar and the footer are the layout's.

```js
// in a section's static {}
this.variants('surface', { popup: '', sidePanel: '', manager: '' }, { default: 'popup' })
this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
this.value('currentItemId', StimulusValueTypes.String, { default: '' })
this.actions({ navigate: 'yo-<section>--<name>-section:navigate' })

// in its template
return Layout.Section.render({
  surface: this.surface,
  slots: { header, pinned, banner, default: content }      // pinned: the side panel only
})

// asking for another section: "Open in Documents", the wizard's end, the profile's Pair
this.dispatch('navigate', { detail: { section: 'documents', currentItemId: 'd12' } })
```

`Layout.Section` lays them out by surface: in the popup and the side panel, a small header and the pinned block that stay while the content scrolls, with the banner, flush, at its top; in the Manager, a large header, the banner flush under it, and the content filling the height left.

The section owns what depends on its own state; the layout owns what doesn't. The not-connected Banner is each section's, from `cloudState`. Each page has its landmarks once, from the frame: the rail or top bar is the `navigation`, the section is in `main`, the footer is `contentinfo`; the section's title is the page's only `<h1>`.

## In Storybook

`Layout/AppLayout`'s stories render the layout with no section components. The cloud's check and the Manager's opening are page managers that reach the cloud and the browser's tabs, which a story has neither of: each story answers them with the `calls` parameter of `.storybook/application_context.js`, which replaces a page manager's static `call` for as long as the story is shown and puts it back in the story's cleanup, and `Profile.Show` reads the story's vault ([messaging.md](messaging.md#in-storybook)). Several layouts on one page all follow the preview's one address. `Layout/Section`'s stories show a section on each surface.

## Not yet

- **The content script's host** (`src/content/scripts.js`, `WidgetRoot`, `WidgetRoots`): a pull request of its own, for the link widget ([#335](https://github.com/AlbertoHdezCerezo/yoleo/issues/335)).
- The sections: each section's ticket adds its line to the section file.
- **The set-up wizard's frame.** ManagerPage's `setup` mode (the TopBar's set-up mode, with its help link, over the sunk background) is the wizard's: its ticket switches the Manager to it for `pairing`. Until then `pairing` shows in the normal frame.
- Counts on the rail and the top bar, with the Downloads and Notices sections.
