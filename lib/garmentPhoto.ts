export const GARMENT_PHOTO_ACCEPT =
  'image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

const MAX_PREPARED_BYTES = 2_500_000; // Leaves room for base64 and JSON in the API request.
const PHOTO_SIZES = [
  { maxEdge: 1600, quality: 0.86 },
  { maxEdge: 1200, quality: 0.8 },
  { maxEdge: 800, quality: 0.72 }
];

function getPhotoType(file: File) {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();

  if (type === 'image/heic' || type === 'image/heif' || /\.hei[cf]$/.test(name)) return 'heic';
  if (type === 'image/jpeg' || type === 'image/jpg' || /\.jpe?g$/.test(name)) return 'jpeg';
  if (type === 'image/png' || type === 'image/webp' || /\.(png|webp)$/.test(name)) return 'transparent';
  throw new Error('Choose a JPG, PNG, WebP, or HEIC photo.');
}

export async function prepareGarmentPhoto(file: File): Promise<Blob> {
  const photoType = getPhotoType(file);
  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    if (photoType !== 'heic') {
      throw new Error('This photo couldn’t be opened. Choose another photo or retake it.');
    }

    try {
      const { heicTo } = await import('heic-to/csp');
      bitmap = await heicTo({ blob: file, type: 'bitmap' });
    } catch {
      throw new Error('This iPhone photo couldn’t be opened. Try taking another photo or selecting a JPG.');
    }
  }

  const canvas = document.createElement('canvas');
  const mimeType = photoType === 'transparent' ? 'image/webp' : 'image/jpeg';
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser couldn’t prepare the photo.');

    for (const { maxEdge, quality } of PHOTO_SIZES) {
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
      if (photo && photo.size > 0 && photo.size <= MAX_PREPARED_BYTES) return photo;
    }

    throw new Error('This photo couldn’t be resized for upload. Choose another photo or retake it.');
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
