/** Long enough to read the small print of a licence. */
const LONGEST_SIDE = 2000;
/** What the server takes, with a little room. */
const MOST_BYTES = { portrait: 190 * 1024, paper: 580 * 1024 };

const asJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));

/**
 * A photograph of a phone as a JPEG that is small enough for a slow line, in Base64. Drawn anew, so nothing
 * that the camera wrote into it goes along. Nothing when the file is no picture that this browser reads.
 */
export async function smallPicture(file: Blob, isPortrait: boolean): Promise<string | undefined> {
  const picture = await createImageBitmap(file).catch(() => undefined);
  if (!picture) return undefined;
  const most = MOST_BYTES[isPortrait ? 'portrait' : 'paper'];
  const canvas = document.createElement('canvas');
  let side = Math.min(isPortrait ? 1000 : LONGEST_SIDE, Math.max(picture.width, picture.height));
  for (;;) {
    const scale = side / Math.max(picture.width, picture.height);
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55]) {
      const jpeg = await asJpeg(canvas, quality);
      if (!jpeg) return undefined;
      if (jpeg.size <= most) return base64Of(jpeg);
    }
    side *= 0.75;
  }
}

const base64Of = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
