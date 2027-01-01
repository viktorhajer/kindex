# KINdex
KINdex is a genealogy tool to map ancestral trees and link scanned historical documents to family members. Users can organize records, attach multiple relatives to a single source, and tag secondary individuals. Future updates will include interactive region-tagging to instantly highlight critical genealogical data.

Demo: https://viktorhajer.github.io/kindex/

Documents can be written as Markdown, linked to multiple people, and are included in data exports and imports.
An empty document editor can also be populated from a Markdown (.md) file; its first heading supplies the document name if the name is blank.
The Documents button in the header opens a searchable list with descriptions and linked people.
The document editor can export its current Markdown content as a black-and-white A4 PDF. Images must be accessible to the browser with cross-origin access enabled.
Family tree sections (a starting person and an optional number of ancestor generations) can be saved and selected from the diagram toolbar; they are included in data exports and imports.
Facts and events have a required type and can be edited with a person's details, shared with other people, linked to the person's sources, and included in data exports and imports. Sharing and deletion changes take effect when the person editor is saved.
Personal notes can be created, edited, or deleted in the sidebar. The diagram shows the note count, and the main toolbar lists all notes and lets you jump to the corresponding person. Notes are included in data exports and imports.
The Statistics button in the header shows person counts, average lifespans (overall, by gender and by generation), record holders, the largest age gap between spouses, the most common first names, and distributions of birth months and zodiac signs.
The marriage duration records use dated marriage and divorce events shared by the two spouses. Only ended marriages count: duration runs from the wedding to the first documented divorce or death of either spouse. Partial dates yield approximate durations.
Media files (JPG, PNG, WebP, OGG, WAV, MP3, MP4, M4V and WebM) can be attached to people from the sidebar. Files and their metadata are stored in the browser's IndexedDB and included in data exports and imports; available storage depends on the browser.
The Media button in the header opens a searchable list of all media items, filterable by type, showing linked people.
Image media items support pan, zoom, and region tagging just like source images: draw a region, assign it to a linked person, and save the media item. Tags are included in exports and imports.
Source images and their metadata are also stored in IndexedDB and included in exports and imports. Previously saved sources retain their metadata; their image files can be selected again and saved.
