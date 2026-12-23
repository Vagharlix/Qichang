A lighter image export for big lists. Tested with a list of 1,000 anime: the image weighs 7.9 MB as a JPEG instead of 44 MB as a PNG, with every cover drawn.

### Added

- *Share* offers the image in two formats: **Image (.png)**, every pixel kept, and **Image, smaller file (.jpg)**, about 5 times lighter and nearly the same look, for big lists and chat apps with an upload limit (Discord: 10 MB).

### Changed

- *Export image* picks the format by itself: a PNG, unless it would weigh over 8 MB; then a JPEG, and a message gives both sizes.
- While a big list loads its covers for the export, the button counts them (for example "Loading covers 420 / 1,000").
