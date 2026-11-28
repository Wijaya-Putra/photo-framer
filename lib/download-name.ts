/** The download name of a Framed Photo: the Photo's name without its extension, plus "-framed.jpg". */
export function framedFileName(photoName: string): string {
  return `${photoName.replace(/(.)\.[^.]*$/, "$1")}-framed.jpg`;
}

/** The Batch ZIP name: photo-framer-YYYY-MM-DD-<6 random chars>.zip, with the user's local date. */
export function zipName(date: Date): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  // Only keeps two downloads on one day apart, so Math.random is enough.
  const random = Array.from({ length: 6 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");
  return `photo-framer-${day}-${random}.zip`;
}

/** The file names in the Batch ZIP, in Batch order. A duplicate name gets -2, -3 and so on. */
export function framedFileNames(photoNames: readonly string[]): string[] {
  // Lower case: Windows and macOS treat "A.jpg" and "a.jpg" as one file when the ZIP is opened.
  const used = new Set<string>();
  return photoNames.map((photoName) => {
    const base = framedFileName(photoName);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = base.replace(/\.jpg$/, `-${n}.jpg`);
    used.add(name.toLowerCase());
    return name;
  });
}
