'use strict';
// UI-02b: Apple-style icons for the phone app only (the desktop keeps its own). The three tab-bar icons are drawn again in a rounder line style and
// each has a filled twin that is shown while its tab is selected. Loaded after shared/icons.js, whose ICONS and icon() it extends.
Object.assign(ICONS, {
  home: '<path d="M4.5 10.2 12 4.2l7.5 6V19a1.5 1.5 0 0 1-1.5 1.5h-3.4v-5.6H9.4v5.6H6A1.5 1.5 0 0 1 4.5 19z"/>',
  users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.6c.4-3.1 3-4.9 6.2-4.9s5.8 1.8 6.2 4.9z"/><path d="M15.6 4.9a3.4 3.4 0 0 1 0 6.2"/><path d="M17.6 14.9c2 .5 3.4 2 3.6 4.7"/>',
  sliders: '<path d="M4 7h8.2M17.8 7H20M4 12h2.2M11.8 12H20M4 17h8.2M17.8 17H20"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="12" r="2.6"/><circle cx="15" cy="17" r="2.6"/>',
  more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/>',   // PH-23: "more" on a visit card
});
const ICONS_FILL = {
  home: '<path d="M4.5 10.2 12 4.2l7.5 6V19a1.5 1.5 0 0 1-1.5 1.5h-3.4v-5.6H9.4v5.6H6A1.5 1.5 0 0 1 4.5 19z" fill="currentColor"/>',
  users: '<circle cx="9" cy="8" r="3.4" fill="currentColor"/><path d="M2.8 19.6c.4-3.1 3-4.9 6.2-4.9s5.8 1.8 6.2 4.9z" fill="currentColor"/><path d="M15.6 4.9a3.4 3.4 0 0 1 0 6.2"/><path d="M17.6 14.9c2 .5 3.4 2 3.6 4.7"/>',
  sliders: '<path d="M4 7h8.2M17.8 7H20M4 12h2.2M11.8 12H20M4 17h8.2M17.8 17H20"/><circle cx="15" cy="7" r="2.6" fill="currentColor"/><circle cx="9" cy="12" r="2.6" fill="currentColor"/><circle cx="15" cy="17" r="2.6" fill="currentColor"/>',
};
const iconFill = (name, cls = '') => `<svg viewBox="0 0 24 24" class="i ${cls}">${ICONS_FILL[name] || ICONS[name]}</svg>`;
