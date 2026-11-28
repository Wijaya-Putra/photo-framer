/** The download name of a Framed Photo: the Photo's name without its extension, plus "-framed.jpg". */
export function framedFileName(photoName: string): string {
  return `${photoName.replace(/(.)\.[^.]*$/, "$1")}-framed.jpg`;
}
