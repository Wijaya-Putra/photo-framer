# Photo Framer

Photo Framer puts a user's photo inside a white border and writes the camera details from the photo's EXIF data under it.

## Language

**Photo**:
The image that the user uploads.
_Avoid_: Picture, image file, upload

**Layout**:
The arrangement of the Photo, the Frame and the text on the Framed Photo: Classic (the default) or Postcard. One Layout applies to the whole Batch.
_Avoid_: Mode, style, template

**Classic**:
The Layout with the Caption under the Photo.
_Avoid_: Polaroid, default mode

**Postcard**:
The Layout with the Location, the Shot Date and the Palette beside the Photo. Postcard has no Caption.
_Avoid_: Travel mode, location mode

**Location**:
The city and country where the user took the Photo, such as "Tokyo, Japan". The app finds it from the GPS data on the device; the user can type or change it for each Photo.
_Avoid_: Place, address, GPS

**Shot Date**:
The day the user took the Photo, such as "Wednesday, 20 July 2024", from the EXIF data. The user can type or change it for each Photo.
_Avoid_: Timestamp, date taken

**Palette**:
The three main colours of the Photo, shown as swatches on a Postcard. Similar colours count as one.
_Avoid_: Swatches, colour scheme, dominant colours

**Frame**:
The border around the Photo. The Frame is white by default; the user can pick black or any other colour. The Caption text turns dark or light, whichever reads better on the Frame colour.
_Avoid_: Border, padding (as a noun for the whole border)

**Caption**:
The text under the Photo. The Caption has up to two lines: the Camera Line and the Exposure Line. A line with no data is left out.
_Avoid_: Text, metadata text, label

**Font**:
The typeface of all the text on the Framed Photo, in both Layouts. Sans-serif is the default. Some Fonts can also draw Japanese characters. One Font applies to the whole Batch and stays the same when the Layout changes.
_Avoid_: Caption Font, typeface, text style

**Caption Edits**:
The user's own text for one Photo's Caption: the camera name after "Shot on", the whole Exposure Line, or both. A line with no edit shows the EXIF text. The tag checkboxes do not change an edited line; "Reset to EXIF" returns it to the EXIF text.
_Avoid_: Overrides, custom caption, manual text

**Camera Line**:
The first Caption line, "Shot on <Make Model>". "Shot on" is fixed and always comes first. With no camera name, the whole line, "Shot on" included, is left out.
_Avoid_: Title, make-model text

**Exposure Line**:
The second Caption line: focal length, aperture, shutter speed and ISO.
_Avoid_: Settings, settings text, setting line

**Framed Photo**:
The final output: the Photo, the Frame and the Caption in one image. The Preview and the download are the same Framed Photo.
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
The one Photo in the Batch that the Preview shows. Rotation and Caption Edits apply to the Selected Photo only.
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
