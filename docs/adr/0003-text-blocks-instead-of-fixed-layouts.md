# Text Blocks instead of fixed Layouts

Users want to move, edit and restyle all the text on the Framed Photo, and to add Layouts such as Instant, Gallery and Spine. So every piece of text is now a Text Block that belongs to one Frame side, and each Layout only places the first Text Blocks and sets the four Frame side sizes. The Frame Plan no longer decides where text goes; the text no longer decides the size of the Frame.

## Considered Options

- Keep the fixed Layouts and add a position offset to each line: less work, but the user cannot add text, restyle it fully, or make a new arrangement, and each new Layout needs new layout code.

## Consequences

- A Text Block never covers the Photo. Its position is measured from its Frame side, so it stays on the Frame for Photos of different heights in one Batch (Original Aspect Ratio). Text too big for its side shrinks to fit; a side at 0 hides its Text Blocks.
- Rotation of a Text Block is in steps of 90° only, so the "never on the Photo" check stays a rectangle check.
- The Caption tag checkboxes, Caption Edits and the separate Postcard text go away. Fields (such as {Model}) fill each Text Block from the data of each Photo, and Text Edits change one Text Block on one Photo.
- The Shutter Count comes from maker data that the EXIF library does not read, so the app decodes it for Nikon, Fujifilm, Pentax/Ricoh and the Sony models whose count position follows from the Model alone. Other cameras have no Shutter Count.
