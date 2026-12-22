# Photo Framer

Photo Framer puts a user's photo inside a border and writes text from the photo's EXIF data on the border.

## Language

**Photo**:
The image that the user uploads.
_Avoid_: Picture, image file, upload

**Layout**:
A starting arrangement of the Frame sides and the Text Blocks: Classic (the default), Postcard, Instant, Gallery or Spine. The user can change the arrangement after picking a Layout. Picking another Layout replaces the whole arrangement. One Layout applies to the whole Batch.
_Avoid_: Mode, style, template

**Arrangement**:
The Layout, the Frame sides, the Frame colour, the Text Blocks and the Palette together. The browser saves the last Arrangement and restores it on the next visit; "Reset settings" clears it. It holds no Photo data and no Text Edits.
_Avoid_: Preset, project, saved settings

**Classic**:
The Layout with a "Shot on" line and an exposure line centred under the Photo.
_Avoid_: Polaroid, default mode

**Postcard**:
The Layout with the Location, the Shot Date and the Palette beside the Photo.
_Avoid_: Travel mode, location mode

**Instant**:
The Layout like an instant-film print: a tall bottom Frame side, two small Text Blocks at the bottom left, and a handwritten signature at the bottom right.
_Avoid_: Polaroid, film card

**Gallery**:
The Layout with small left-aligned text under the Photo: the Location and the Shot Date at the left, a number at the right.
_Avoid_: Museum, exhibition

**Spine**:
The Layout with a wide left Frame side and its text turned to read from bottom to top.
_Avoid_: Side caption, vertical mode

**Frame**:
The border around the Photo. Each of the four Frame sides has its own size. The Frame is white by default; the user can pick black or any other colour.
_Avoid_: Border, padding (as a noun for the whole border)

**Text Block**:
One piece of text on one Frame side, with its own content, position, Font, size, colour, weight, alignment and rotation (in steps of 90°). The user can move, edit, add or delete a Text Block. A Text Block never covers the Photo; text too big for its Frame side shrinks to fit. The Text Blocks apply to the whole Batch.
_Avoid_: Text box, label, layer, element, Caption

**Field**:
A name in braces in a Text Block, such as {Model} or {Location}, that shows the data of each Photo, formatted for reading ("1/200s", not the raw EXIF value). A Field can carry a short format after a colon, such as {ShotDate:dd} or {ShutterCount:3}. A Field with no data leaves out itself and the spaces next to it. A Text Block with no data in any of its Fields, or with no Shutter Count for its Shutter Count Field, does not show.
_Avoid_: Placeholder, variable, tag (in the text)

**Shutter Count**:
The number of photos the camera took up to and including this Photo, from the maker's own data in the EXIF. Some cameras do not record it. The Sony A6700, A7C II, A7CR and FX2 count only the photos taken with the mechanical shutter, so their number can be lower. Some other Sony models do not count silent-shutter photos, or start again after 65535.
_Avoid_: File number, image number, actuations

**Text Edit**:
The user's own text for one Text Block on one Photo, in place of the Batch text. "Reset" returns the Batch text.
_Avoid_: Caption Edits, override, custom caption

**Font**:
The typeface of one Text Block. Sans-serif is the default. Some Fonts can also draw Japanese characters.
_Avoid_: Caption Font, typeface, text style

**Location**:
The city and country where the user took the Photo, such as "Tokyo, Japan". The app finds it from the GPS data on the device.
_Avoid_: Place, address, GPS

**Shot Date**:
The day the user took the Photo, from the EXIF data, such as "Wednesday, 20 July 2024". The Shot Date Field can show it in a shorter format, such as "July 2024", "2024年7月", "2024.07.20" or only the day.
_Avoid_: Timestamp, date taken

**Palette**:
The three main colours of the Photo, shown as swatches on a Frame side. The user can move the Palette like a Text Block and add it to any Layout. Similar colours count as one.
_Avoid_: Swatches, colour scheme, dominant colours

**Framed Photo**:
The final output: the Photo, the Frame and the Text Blocks in one image. The Preview and the download are the same Framed Photo.
_Avoid_: Framed image, output, result

**Aspect Ratio**:
The width-to-height ratio of the Photo area inside the Frame. The user picks a preset, a custom W:H value, or Original.
_Avoid_: Ratio, crop, size

**Original**:
The Aspect Ratio of the Photo itself. With Original, the Photo is not cropped.
_Avoid_: Native, auto, none

**Rotation**:
A turn of the Photo in steps of 90°. Rotation starts from the orientation that the camera recorded in the EXIF data.
_Avoid_: Orientation (that is the camera's EXIF value, not the user's turn)

**Batch**:
All the Photos that the user loads at the same time. One set of settings applies to every Photo in the Batch.
_Avoid_: Album, collection, set

**Batch ZIP**:
One download that holds the Framed Photo of every Photo in the Batch. Each file inside takes the name of its Photo; two Photos with the same name get "-2", "-3" and so on.
_Avoid_: Archive, bulk download, export

**Selected Photo**:
The one Photo in the Batch that the Preview shows. Rotation and Text Edits apply to the Selected Photo only.
_Avoid_: Current photo, active image

**Preview**:
The Framed Photo of the Selected Photo, as the page shows it before the download.
_Avoid_: Live preview, server preview

**Download Width**:
The width of the downloaded Framed Photo: 1080 px (the default), 2048 px, 4096 px, or Full. When the Framed Photo is bigger than the canvas limit of the browser, the app makes it smaller and tells the user.
_Avoid_: Output size, resolution, export size

**Full**:
The Download Width that keeps every pixel of the cropped Photo. The Photo area is as wide as the cropped Photo.
_Avoid_: Max, original size, native
