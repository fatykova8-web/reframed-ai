import { env, pipeline, RawImage, type BackgroundRemovalPipeline } from '@huggingface/transformers';

const MAX_CUTOUT_SIZE = 700;
const MASK_MODEL = 'onnx-community/ormbg-ONNX';
const MASK_MODEL_REVISION = '034e2d884afbab897e10e78fc5bb566b29533fd6';
let segmenter: Promise<BackgroundRemovalPipeline> | undefined;

function getSegmenter() {
  if (!segmenter) {
    if (env.backends.onnx.wasm) {
      env.backends.onnx.wasm.proxy = true;
    }
    segmenter = pipeline('background-removal', MASK_MODEL, {
      revision: MASK_MODEL_REVISION,
      device: 'wasm',
      dtype: 'q8'
    }).catch((error) => {
      segmenter = undefined;
      throw error;
    });
  }

  return segmenter;
}

function hasTransparentBackground(image: RawImage) {
  let transparent = 0;
  for (let alpha = 3; alpha < image.data.length; alpha += 4) {
    if (image.data[alpha] < 16) transparent++;
  }
  return transparent > image.width * image.height * 0.02;
}

export async function createGarmentCutout(photo: Blob): Promise<string> {
  const bitmap = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  let context: CanvasRenderingContext2D;

  try {
    const scale = Math.min(1, MAX_CUTOUT_SIZE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const canvasContext = canvas.getContext('2d');
    if (!canvasContext) throw new Error('Image canvas unavailable.');
    context = canvasContext;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }

  const source = RawImage.fromCanvas(canvas);
  const cutout = hasTransparentBackground(source) ? source : await (await getSegmenter())(source);
  if (!hasTransparentBackground(cutout)) throw new Error('The garment background could not be separated.');

  let left = cutout.width;
  let top = cutout.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < cutout.height; y++) {
    for (let x = 0; x < cutout.width; x++) {
      const alpha = (y * cutout.width + x) * 4 + 3;
      if (cutout.data[alpha] < 16) cutout.data[alpha] = 0;
      if (cutout.data[alpha] < 128) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error('No garment silhouette was found.');

  const padding = 4;
  const cropped = await cutout.crop([left - padding, top - padding, right + padding, bottom + padding]);
  canvas.width = cropped.width;
  canvas.height = cropped.height;
  context.drawImage(cropped.toCanvas(), 0, 0);
  return canvas.toDataURL('image/png');
}
