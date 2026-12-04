import OpenAI from 'openai';
import { garmentDnaText } from '@/lib/garmentDna';
import type { ItemAnalysis, Recommendation } from '@/lib/types';

export async function generateMoodboardImage({
  analysis,
  recommendation,
  requestId,
  lookId
}: {
  analysis: ItemAnalysis;
  recommendation: Pick<Recommendation, 'title' | 'reference' | 'unexpectedMove' | 'pairings' | 'rationale' | 'explanation'>;
  requestId?: string;
  lookId?: string;
}): Promise<{ moodboardImage: string | null; moodboardError?: string }> {
  if (process.env.GENERATE_MOODBOARD_IMAGES === 'false') {
    console.info('[moodboard] Skipping synchronous moodboard image generation', {
      requestId,
      lookId,
      enabled: false
    });
    return { moodboardImage: null, moodboardError: 'Image generation is disabled in the server settings.' };
  }

  const garmentCategory = String(analysis.category || 'garment').toLowerCase();
  const blockedGarmentTerms = [
    garmentCategory,
    'shirt',
    'blouse',
    'top',
    'dress',
    'skirt',
    'jacket',
    'vest',
    'sweater',
    't-shirt',
    'crop top',
    'jumpsuit',
    'overalls'
  ]
    .filter((term, index, terms) => Boolean(term) && terms.indexOf(term) === index)
    .join(', ');

  const collagePrompt = `Create a square fashion outfit inspiration collage / flat-lay for this styling recommendation.

Look title:
${recommendation.title}

Reference:
${recommendation.reference || 'No specific reference'}

Unexpected styling move:
${recommendation.unexpectedMove || 'None'}

Supporting pieces to show:
${recommendation.pairings.map((pairing) => `- ${pairing}`).join('\n')}

Styling rationale:
${recommendation.rationale}

Explanation:
${recommendation.explanation}

Important composition rule:
- The app will overlay the user's exact uploaded garment photo on top of this collage.
- Generate the supporting outfit pieces, accessories, color mood, and reference atmosphere around a clean open space in the upper-left area.
- Do not recreate, repaint, redraw, replace, or include another version of the uploaded garment.
- Do not include any standalone ${blockedGarmentTerms} that could be mistaken for the uploaded item.
- Show all key pairing items named in the look, arranged as a polished styling board around the reserved source-item space.
- Do not show a human model.
- Do not include text, labels, captions, UI, or watermarks.
- Keep the composition clean, editorial, and useful for deciding whether to wear the outfit.
- Use the selected reference as atmosphere and styling taste only; the uploaded garment itself is already handled by the app overlay.

Uploaded garment already handled by overlay:
${garmentDnaText(analysis)}`;

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    console.info('[moodboard] Sending moodboard image request', {
      requestId,
      lookId,
      model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-flare'
    });

    const imageResponse = await openai.images.generate({
      model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-flare',
      prompt: collagePrompt,
      quality: 'low',
      size: '1024x1024',
      output_format: 'jpeg',
      output_compression: 85
    });

    console.info('[moodboard] Moodboard image response received', {
      requestId,
      lookId,
      hasData: Boolean(imageResponse.data?.length)
    });

    const first = imageResponse.data?.[0];
    if (first?.b64_json) return { moodboardImage: `data:image/jpeg;base64,${first.b64_json}` };
    if (first?.url) return { moodboardImage: first.url };
    return { moodboardImage: null, moodboardError: 'The image API returned no image.' };
  } catch (error) {
    const status = error instanceof OpenAI.APIError ? error.status : undefined;
    console.error('Moodboard image request failed', { requestId, lookId, status });
    return {
      moodboardImage: null,
      moodboardError: status
        ? `Image generation failed (OpenAI HTTP ${status}).`
        : 'Could not reach the image API.'
    };
  }
}
