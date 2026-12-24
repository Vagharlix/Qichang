### Added

- Undo and redo for every change to the open tierlist, up to 100 steps back: two buttons in the toolbar, `Ctrl` + `Z` and `Ctrl` + `Y` (`⌘` on a Mac). A whole import is undone at once. The steps are forgotten when you leave the page
- *Back up all* in *My tierlists* saves every list in one file. Open it with *Import file*, in this browser or another: the missing lists come back, those already there are left alone, and nothing is replaced

### Changed

- The site is now called Qichang, with a new logo: 夯, the top tier in Chinese rankings, written with a brush. The lists already saved stay where they are
- The Docker image is now `ghcr.io/vagharlix/qichang`; the old one gets no more updates. [How to switch](https://github.com/Vagharlix/Qichang/blob/main/docs/deployment.md#updates)

### Fixed

- A change made just before reloading or closing the page is no longer lost
- Opening a tierlist without changing it no longer moves it to the top of *My tierlists*
