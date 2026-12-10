# Pages

The three pages YoLeo opens, the popup, the side panel and the Manager, and their layouts: how a page starts, which section it shows, how a section plugs into it, and the cloud's status. Ticket: [#333](https://github.com/AlbertoHdezCerezo/yoleo/issues/333). The boards are Dp01 (popup), Ds01 (side panel) and Dm01 (Manager); the frames are PanelFrame and ManagerPage ([components.md](components.md)).

```
src/app/initializers/
  popup.html, popup.js                 the popup
  side_panel.html, side_panel.js       the side panel
  manager.html, manager.js             the Manager
  start_page.js                        startPage({ Layout, sender }): the logger, the database, the publisher, the context, the components, the layout
src/app/components/surfaces/
  base_layout.js                       BaseLayout: what the three layouts share
  popup/layout_component.js            Surfaces.Popup.Layout
  side_panel/layout_component.js       Surfaces.SidePanel.Layout
  manager/layout_component.js          Surfaces.Manager.Layout
  <surface>/sections/                  each surface's sections, added by their tickets
src/app/components/layout/section_component.js  Layout.Section: what every section draws, its header, pinned block, banner and content
src/lib/browser/manager_tab.js         ManagerTab: opens the Manager at a section, or brings it forward
```

## The pages

| Page | Source | Manifest key | Built at | `sender` | Body |
|---|---|---|---|---|---|
| Popup | `popup.html` | `action` (Chrome), `browser_action` (Firefox) | `action/index.html` | `'popup'` | 480×600 (decision 1) |
| Side panel | `side_panel.html` | `side_panel` and the `sidePanel` permission (Chrome), `sidebar_action` (Firefox) | `sidebar/index.html` | `'sidePanel'` | the panel's height |
| Manager | `manager.html` | `options_ui`, `open_in_tab` | `options/index.html` | `'manager'` | the tab's height |

Extension.js names each built page's folder after its manifest key, not after its source file, so `sender.js` knows the pages by their built paths (`PAGES`), and `test/manifest.test.js` checks both builds give those. The Manager is the options page: the page for YoLeo's settings, opened in a tab.

Each page's HTML sets `lang="en"`, the title "YoLeo", the body's size and the page's colours (`tw:bg-page tw:text-ink`). Its script imports the fonts and the styles and calls `startPage` with its surface's layout and its sender:

```js
// src/app/initializers/side_panel.js (the popup's and the Manager's differ only in these two names)
startPage({ Layout: Surfaces.SidePanel.Layout, sender: 'sidePanel' })
```

**`startPage`** starts, in order:

1. a `Logger` keeping its logs in memory (`MemoryLogStore`), as the background does until the logs view decides where they go; its context names the page only ([SE-5](../requirements/non-functional-requirements.md#se-5));
2. the database the page managers read (`BaseModel.useDatabase`), the background's, which the page shares ([managers.md](managers.md#managers-that-run-in-the-page));
3. the page's `MessageClient`, with the page's sender: the models' publisher (`BaseModel.usePublisher`), since a model that publishes events, such as a notice's `NoticeCreated`, throws without one; and the page's application context, provided to the body ([messaging.md](messaging.md#application-context)) before any component connects;
4. the components, registered with one Stimulus application;
5. the surface's layout, rendered into the body with the manifest's version, at the section and item the page's address names (below).

## The layouts

Each surface has a layout of its own, `Surfaces.<Surface>.Layout`, which extends `BaseLayout`. A layout draws the page's frame once, and the current section inside it. It knows the current section, its item and the cloud's state. It adds no box of its own (`display: contents`): the frame fills the body.

- **The frame** is PanelFrame in the popup and the side panel (the NavRail on the left, the section in `main`, the footer) and ManagerPage in the Manager (the TopBar, the section in a centred `main`, the footer). It never changes when the user switches sections: only the section inside `main` does, so the rail's or the top bar's button keeps the focus.
- **The section** is a component of its own, one per surface, in `surfaces/<surface>/sections/`. It draws a `Layout.Section`: its header, the pinned block (side panel only), the banner and its content.

```js
Surfaces.Manager.Layout.render({
  values: { section: 'documents', item: 'd12', version: '1.0.0' }
})
```

| Option | Kind | Notes |
|---|---|---|
| `section` | value | One the surface shows; `new-download` unless given. Rendering it with another raises an `ArgumentError`. |
| `item` | value | The item open in the section, whose detail it shows (`d12`), empty for none. It matches ListItem's `current`, the row whose detail is open, not select mode's `selected`. |
| `cloudState` | value | The layout's own: `checking` at first, then what the check finds. |
| `version` | value | Required: the manifest's, for the footer. |

What each surface says of itself is a static member of its layout:

| Member | Popup | Side panel | Manager |
|---|---|---|---|
| `surface` | `'popup'` | `'sidePanel'` | `'manager'` |
| `sections` | the rail's five | the rail's five | the five, `profile` and `pairing` |
| `sectionComponents` | its sections' components, by section; each section's ticket adds its line | the same | the same |
| `frame(layout, parts)` | PanelFrame | PanelFrame | ManagerPage |

A section with no component yet shows a `Section` with its header, titled with the section's name, and nothing under it: no placeholder words that a section replaces later.

### The sections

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

### Where a page opens

A page opens on New download, unless its address names a section: `options/index.html?section=documents&item=d12`. `startPage` reads `section` and `item` once, when the page loads; a section the surface doesn't show opens New download. Only the Manager is opened at an address, by `ManagerTab`. After that the layout's values say where the page is: switching sections doesn't change the address, and there is no Back.

### Switching sections

Every switch is the layout's `switchSection`, which sets `section` and `item`.

- **The rail and the top bar.** Their items are buttons, current on the layout's `section` (`aria-current="page"`); each passes its section as the action's param (`params.section`).
- **A section's `switchSection { section, item }`.** A section asks for another section, and an item in it, with the event's detail: "Open in Documents", the wizard's end, the profile's Pair.
- **The Manager's sections.** In the popup and the side panel, a section the surface doesn't show (`profile`, `pairing`) opens the Manager there (`ManagerTab.open({ section, item })`) instead. The popup then closes (`window.close()`), since the Manager is in front; the side panel stays open beside it.
- **The avatar's `openProfile`.** A switch to `profile`: the Manager shows it; the popup and the side panel open the Manager on it.
- **Focus.** The frame stays, so a switch from the rail or the top bar leaves the focus on the button pressed. After a switch asked from inside a section, whose control is gone with it, the focus moves to the new section's `<h1>` (SectionHeader's title, `tabindex="-1"`). The avatar stays, and so does the focus.
- **Titles.** The popup and the side panel are titled "YoLeo"; the Manager "<Section> · YoLeo", following the section, so the tab and screen readers say where the user is.

Only the current section is mounted: switching away disconnects its component, and its state goes with it.

**`ManagerTab.open({ section, item = null })`** opens the Manager at that address. An open Manager tab, found with `runtime.getContexts` (YoLeo's own pages, with their addresses, which `tabs.query` would hide without the `tabs` permission), is brought forward and loaded at the address; otherwise a new one opens with `tabs.create({ url, openerTabId })`, the reader's tab (`Tab.active()`) as its opener, so its New download reads that tab. It is a plain class next to `Tab`, not a page manager.

### The cloud's status

When it connects, and when the CloudStatusIndicator is pressed, the layout sets `checking` at once ([PE-1](../requirements/non-functional-requirements.md#pe-1)) and calls `Managers.Cloud.ConnectivityCheck.call()` ([managers.md](managers.md#the-cloud-and-folders-managers)), a page manager: `connected`, `notConnected` or `noAccess`. A `CloudError` it throws (a `ProtocolError`, [SH-8](../requirements/functional-requirements.md#sh-8)) shows `notConnected`; any other error shows `notConnected` too, and goes to Stimulus's error handler. The layout also follows `CloudStatusChanged`, which the Account managers publish from another page. It passes the state, with its words, to the CloudStatusIndicator and to the section, whose banner or note says it ([UC45](../requirements/use-cases.md#uc45)).

| State | The indicator's label |
|---|---|
| `checking` | Checking the reMarkable cloud… |
| `connected` | reMarkable cloud: connected |
| `notConnected` | reMarkable cloud: not connected |
| `noAccess` | reMarkable cloud: no access |

### Set-up first

The Manager's layout calls `Managers.Profile.Show.call()` when it connects: with no account, it switches to `pairing`, the wizard ([UC1](../requirements/use-cases.md#uc1)). The popup and the side panel keep their sections: each section shows its "Set up YoLeo first" state, and its "Set up YoLeo" is a `switchSection` to `pairing`, which opens the Manager on the wizard.

**The set-up page.** The Manager draws `pairing` on ManagerPage's `setup` mode, not in the sections' frame: the TopBar in its set-up mode (the wordmark, "Set up" and "Help with set-up", reMarkable's support in a new tab), the wizard's card centred on the sunk background, and the footer. Leaving the wizard for another section brings the sections' frame back.

**The wizard** is `Surfaces.Manager.Sections.PairingSection` ([#342](https://github.com/AlbertoHdezCerezo/yoleo/issues/342)), the only section that draws no `Layout.Section`: it draws a SetupWizardCard, whose heading is the page's `<h1>`. Its three steps:

1. **Sign in.** "Sign in at my.remarkable.com, then select Connect". Connect calls `Managers.Account.Connect.call(context)` ([managers.md](managers.md#the-account-managers)); the card is busy while it waits. Each error it throws is a danger banner, and the step stays: `AccessLostError` (nobody signed in), `AccountAlreadyConnectedError` (an account in use, [PA-3](../requirements/functional-requirements.md#pa-3)), `NetworkError` (reMarkable not answering, [F1](../requirements/use-cases.md#f1)), and any other error, which also goes to Stimulus's error handler. An account in use offers Disconnect, `Managers.Account.Unpair.call(context)`; its `NoAccountError` means another page did it already. When the wizard opens, `Managers.Profile.Show.call()` finding an account in use shows that banner straight away.
2. **Connected:** since when ([PA-2](../requirements/functional-requirements.md#pa-2)). Continue calls `Managers.Configurations.List.call()`.
3. **Done:** the connection again, where documents go ([CO-1](../requirements/functional-requirements.md#co-1)), left out when the configurations can't be listed, and how to send one. "Start using YoLeo" switches to `new-download`, "Change where documents go" to `configurations`.

The new step's heading takes the focus. The section keeps the account's id, status and `connectedAt` only: the cloud's id for it never reaches the page's DOM ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## The sections' contract

A surface's layout renders the current section's component inside the frame's `main`:

```js
SectionComponent.render({                // the layout's sectionComponents[section]
  values: { cloudState: this.cloudState, item: this.item },
  actions: { switchSection: this.boundMethodToChildComponent('switchSection') }
})
```

Every section is one surface's, in `surfaces/<surface>/sections/`, declares the same options, and draws a `Layout.Section` on its own surface, filling its `header`, `pinned`, `banner` and content itself. It never draws the frame: the rail, the top bar and the footer are the layout's.

```js
// src/app/components/surfaces/side_panel/sections/notices_section_component.js
export class NoticesSectionComponent extends BaseComponent {
  static {
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
    this.value('item', StimulusValueTypes.String, { default: '' })
    this.actions({ switchSection: 'yo-surfaces--side-panel--sections--notices-section:switch-section' })
  }

  static template () {
    return SectionComponent.render({
      surface: 'sidePanel',
      slots: { header, pinned, banner, default: content }    // pinned: the side panel only
    })
  }

  // asking for another section: "Open in Documents", the wizard's end, the profile's Pair
  openDocument (id) {
    this.dispatch('switch-section', { detail: { section: 'documents', item: id } })
  }
}

// and its line in the surface's layout
static get sectionComponents () {
  return { notices: Sections.NoticesSection }
}
```

- `section` is one of the sections above; `item` is optional. A section the surface doesn't show opens the Manager there.
- The section reads and writes models through page managers and models, as any page code does. The page has set the database and the publisher (`BaseModel.useDatabase`, `BaseModel.usePublisher`), so a model that publishes events, such as a notice's `NoticeCreated`, saves from a section as from the background.
- `Layout.Section` lays them out by surface: in the popup and the side panel, a small header and the pinned block that stay while the content scrolls, with the banner, flush, at its top; in the Manager, a large header, the banner flush under it, and the content filling the height left.
- The section owns what depends on its own state; the layout owns what doesn't. The not-connected Banner is each section's, from `cloudState`. Each page has its landmarks once, from the frame: the rail or top bar is the `navigation`, the section is in `main`, the footer is `contentinfo`; the section's title is the page's only `<h1>`.

## In Storybook

`Surfaces/Popup/Layout`, `Surfaces/SidePanel/Layout` and `Surfaces/Manager/Layout` render each layout with the section components it has, the Manager's set-up wizard so far; a section without one shows its empty `Section`. The cloud's check is a page manager that reaches the cloud, which a story doesn't have: each story answers it with the `calls` parameter of `.storybook/application_context.js`, which replaces a page manager's static `call` for as long as the story is shown and puts it back in the story's cleanup, and `Profile.Show` reads the story's vault ([messaging.md](messaging.md#in-storybook)). `Layout/Section`'s stories show a section on each surface.

## Not yet

- **The content script's host** (`src/content/scripts.js`, `WidgetRoot`, `WidgetRoots`): a pull request of its own, for the link widget ([#335](https://github.com/AlbertoHdezCerezo/yoleo/issues/335)).
- The sections: each section's ticket adds it to its surface's `sections/` and its line to the layout's `sectionComponents`.
- **An address that follows the section** (the Manager's Back and Forward, a link to a section): later, if it's needed.
- Counts on the rail and the top bar, with the Downloads and Notices sections.
