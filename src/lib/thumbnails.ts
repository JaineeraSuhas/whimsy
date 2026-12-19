// One object URL per photo for the life of the page, so a card scrolling back into view
// shows its picture at once instead of reloading it.
const urls = new Map<string, string>();

export function thumbnailUrl(photo: { id: string; thumbnail: Blob }) {
  let url = urls.get(photo.id);
  if (!url) {
    url = URL.createObjectURL(photo.thumbnail);
    urls.set(photo.id, url);
  }
  return url;
}

export function releaseThumbnail(id: string) {
  const url = urls.get(id);
  // Cards may still be loading it until the screen has updated.
  if (url) setTimeout(() => URL.revokeObjectURL(url), 5000);
  urls.delete(id);
}

export function releaseAllThumbnails() {
  [...urls.keys()].forEach(releaseThumbnail);
}
