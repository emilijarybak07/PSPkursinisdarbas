import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import type { ClothingAnalysisResult } from '../types/fashion.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const KNOWN_AESTHETICS = [
  'Scandinavian Minimalism',
  'Quiet Luxury',
  'Dark Avant-Garde',
  'Heritage Workwear',
  'Technical Gorpcore',
  'Parisian Effortless',
  'Japanese Americana',
  'Architectural Tailoring',
];

export async function analyzeClothingImage(
  base64Data: string,
  mimeType: string,
): Promise<ClothingAnalysisResult> {
  const ai = getGeminiClient();

  const prompt = `Analyze the uploaded image strictly as a fashion & garment visual recognizer.
First determine whether the image clearly shows clothing, outerwear, footwear, or a fashion accessory/outfit.
If the image is blurry, blank, completely unrelated to fashion/clothing (e.g. random landscape, text screenshot, pet, food without apparel), or unrecognizable, set recognized to false and give a clear rejectionReason.
If recognized is true:
- Identify the primary clothingType (e.g., Overcoat, Trench Coat, Blazer, Chore Jacket, Jacket, Knitwear, Trousers, Shirt, Jeans, Vest, Top, Bag).
- Identify silhouette (e.g., "oversized boxy", "wide-leg relaxed", "elongated draped", "structured tailored", "boxy utility cut", "longline tailored", "relaxed straight").
- Identify mainColors (up to 3 concise color names like Camel, Charcoal, Oatmeal, Indigo, Black, Olive, Ecru, Navy).
- Identify material if recognizable from weave/drape/texture (e.g., Wool, Cashmere, Cotton Canvas, Cotton Twill, Ripstop Nylon, Selvedge Denim, Cotton Poplin, Boiled Wool, Leather; or "Mixed / Unclear" if indistinguishable).
- Extract 3 to 6 visible garment details (e.g., "corduroy collar", "utility pockets", "front pleats", "belted waist", "storm flap", "taped seams", "double-breasted", "raglan sleeves", "button closure", "asymmetric closure", "dropped shoulders").
- Classify fashionAesthetic using the closest match from this list when applicable: ${KNOWN_AESTHETICS.join(', ')}.
- Extract 3 to 6 concise styleCharacteristics (e.g., "oversized", "clean lines", "utility pockets", "asymmetric", "relaxed tailoring", "waterproof", "pleated", "monochrome").
- Provide a brief 1-sentence confidenceNote summarizing the visual garment cues.
Do NOT invent brand names or popularity scores.`;

  const candidateModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
  let response: GenerateContentResponse | undefined;
  let lastError: unknown;

  for (const modelName of candidateModels) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              {
                text: prompt,
              },
            ],
          },
          config: {
            systemInstruction:
              'You are a precise computer-vision fashion stylist analyzing garment silhouettes, visible construction details, materials, colors, and aesthetic taxonomy. Return valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recognized: {
                  type: Type.BOOLEAN,
                  description:
                    'True if clothing, footwear, or fashion accessories are clearly recognizable.',
                },
                rejectionReason: {
                  type: Type.STRING,
                  description:
                    'Empty string if recognized, otherwise a helpful reason why the garment could not be identified.',
                },
                clothingType: {
                  type: Type.STRING,
                  description:
                    'Primary garment category (e.g. Overcoat, Chore Jacket, Jacket, Knitwear, Trousers, Shirt, Jeans, Bag).',
                },
                silhouette: {
                  type: Type.STRING,
                  description:
                    'Garment silhouette and cut (e.g. oversized boxy, wide-leg relaxed, elongated draped, structured tailored).',
                },
                mainColors: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Up to 3 dominant colors observed in the garment.',
                },
                material: {
                  type: Type.STRING,
                  description:
                    'Recognized fabric or material, or "Mixed / Unclear" if not determinable.',
                },
                details: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    '3 to 6 visible garment details (e.g. patch pockets, corduroy collar, front pleats, belted waist, storm flap).',
                },
                fashionAesthetic: {
                  type: Type.STRING,
                  description: 'Closest fashion aesthetic category.',
                },
                styleCharacteristics: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 6 concise structural and styling traits.',
                },
                confidenceNote: {
                  type: Type.STRING,
                  description: 'One concise sentence explaining the visual garment traits observed.',
                },
              },
              required: [
                'recognized',
                'rejectionReason',
                'clothingType',
                'silhouette',
                'mainColors',
                'material',
                'details',
                'fashionAesthetic',
                'styleCharacteristics',
                'confidenceNote',
              ],
            },
          },
        });
        break;
      } catch (err: unknown) {
        lastError = err;
        const status = (err as { status?: number })?.status;
        const isTransient = status === 503 || status === 429;
        if (!isTransient) {
          throw err;
        }
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 450));
        }
      }
    }
    if (response) break;
  }

  if (!response && lastError) {
    throw lastError;
  }

  const rawText = (response?.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty analysis response.');
  }

  const parsed = JSON.parse(rawText) as ClothingAnalysisResult;
  return {
    recognized: Boolean(parsed.recognized),
    rejectionReason: parsed.rejectionReason || '',
    clothingType: parsed.clothingType || 'Apparel',
    silhouette: parsed.silhouette || '',
    mainColors: Array.isArray(parsed.mainColors) ? parsed.mainColors.slice(0, 4) : [],
    material: parsed.material || 'Mixed / Unclear',
    details: Array.isArray(parsed.details) ? parsed.details.slice(0, 6) : [],
    fashionAesthetic: parsed.fashionAesthetic || 'Scandinavian Minimalism',
    styleCharacteristics: Array.isArray(parsed.styleCharacteristics)
      ? parsed.styleCharacteristics.slice(0, 6)
      : [],
    confidenceNote: parsed.confidenceNote || '',
  };
}
