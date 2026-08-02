import type { Context } from "hono";
import { resolveItemImage } from "../lib/storage.js";
import {
  AGNES_API_KEY,
  AGNES_ENDPOINT,
  HAS_AGNES_API_KEY,
} from "../lib/env.js";
import {
  agnesUnavailableResponse,
  isAgnesTransportFailure,
  markAgnesUnavailable,
} from "../lib/agnesHealth.js";
import { requireAuthUserId } from "../lib/requestAuth.js";
import { getUserWardrobeItems } from "../lib/userWardrobe.js";
import {
  getGarmentType,
  outfitHasTopAndBottom,
  sortItemIdsByGarmentType,
  summarizeWardrobe,
} from "../lib/garmentType.js";
import { getStringArray, isRecord, parseJsonResponse } from "../lib/utils.js";

const AGNES_TIMEOUT_MS = 50_000;

function slimWardrobeItem(item: Record<string, unknown>) {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    garmentType: getGarmentType(item),
    color: item.color ?? item.colour,
  };
}

async function askAgnesForOutfits(prompt: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AGNES_TIMEOUT_MS);

  try {
    const aiResponse = await fetch(AGNES_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AGNES_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "agnes-2.0-flash",
        messages: [
          {
            role: "system",
            content:
              "You are a fashion stylist API. Always return valid JSON only.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
      }),
      signal: controller.signal,
    });

    if (!aiResponse.ok) {
      throw new Error(`AI API request failed (${aiResponse.status})`);
    }

    const aiData: unknown = await aiResponse.json();
    const rawText =
      isRecord(aiData) &&
      Array.isArray(aiData.choices) &&
      isRecord(aiData.choices[0]) &&
      isRecord(aiData.choices[0].message) &&
      typeof aiData.choices[0].message.content === "string"
        ? aiData.choices[0].message.content
        : undefined;

    if (!rawText) {
      throw new Error("No response from AI");
    }

    return parseJsonResponse(rawText);
  } catch (error: unknown) {
    if (isAgnesTransportFailure(error)) {
      markAgnesUnavailable();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function pickItemIdByCategory(
  category: "top" | "bottom",
  items: Record<string, unknown>[],
  excludeIds: Set<string>,
) {
  const match = items.find((item) => {
    if (typeof item.id !== "string" || excludeIds.has(item.id)) return false;
    return getGarmentType(item) === category;
  });
  return typeof match?.id === "string" ? match.id : null;
}

function removeDuplicateCoreItems(
  itemIds: string[],
  items: Record<string, unknown>[],
) {
  const itemById = new Map(
    items
      .filter((item) => typeof item.id === "string")
      .map((item) => [item.id as string, item]),
  );
  const usedCategories = new Set<string>();

  return itemIds.filter((id) => {
    const item = itemById.get(id);
    if (!item) return false;

    const type = getGarmentType(item);
    if (!["top", "bottom", "shoes"].includes(type)) return true;
    if (usedCategories.has(type)) return false;

    usedCategories.add(type);
    return true;
  });
}

function synthesizeOutfits(
  wardrobeItems: Record<string, unknown>[],
  count = 2,
) {
  const tops = wardrobeItems.filter((item) => getGarmentType(item) === "top");
  const bottoms = wardrobeItems.filter(
    (item) => getGarmentType(item) === "bottom",
  );
  const dresses = wardrobeItems.filter(
    (item) => getGarmentType(item) === "dress",
  );
  const shoes = wardrobeItems.filter(
    (item) => getGarmentType(item) === "shoes",
  );

  const outfits: Record<string, unknown>[] = [];

  if (dresses.length > 0) {
    for (let i = 0; i < Math.min(count, dresses.length); i += 1) {
      const dress = dresses[i];
      const shoe = shoes[i % Math.max(shoes.length, 1)];
      const ownedItemIds =
        shoes.length > 0 && typeof shoe?.id === "string"
          ? [dress.id as string, shoe.id as string]
          : [dress.id as string];
      outfits.push({
        name: `Dress look ${i + 1}`,
        ownedItemIds,
        shopItemIds: [],
        totalShopPrice: 0,
        reason:
          "Built from your wardrobe with a dress as the main piece, plus shoes when available.",
        occasionFit: "Medium",
        weatherFit: "Medium",
        styleNotes: "Wardrobe-balanced",
      });
    }
  }

  if (tops.length > 0 && bottoms.length > 0) {
    const remaining = Math.max(count - outfits.length, 1);
    for (let i = 0; i < remaining; i += 1) {
      const top = tops[i % tops.length];
      const bottom = bottoms[i % bottoms.length];
      const shoe = shoes.length > 0 ? shoes[i % shoes.length] : null;
      const ownedItemIds = [
        top.id as string,
        bottom.id as string,
        ...(shoe && typeof shoe.id === "string" ? [shoe.id] : []),
      ];
      outfits.push({
        name: `Everyday look ${i + 1}`,
        ownedItemIds,
        shopItemIds: [],
        totalShopPrice: 0,
        reason:
          "Built from your wardrobe with one top and one bottom so the outfit is complete.",
        occasionFit: "Medium",
        weatherFit: "Medium",
        styleNotes: "Wardrobe-balanced",
      });
    }
  }

  return outfits.slice(0, count);
}

function ensureTopAndBottom(
  ownedItemIds: string[],
  wardrobeItems: Record<string, unknown>[],
) {
  const wardrobeById = new Map(
    wardrobeItems
      .filter((item) => typeof item.id === "string")
      .map((item) => [item.id as string, item]),
  );

  let owned = [...ownedItemIds];
  const usedIds = () => new Set(owned);

  const fillMissing = (category: "top" | "bottom", ownedIds: string[]) => {
    const exclude = usedIds();
    const wardrobePick = pickItemIdByCategory(
      category,
      wardrobeItems,
      exclude,
    );
    if (wardrobePick) {
      ownedIds.push(wardrobePick);
      exclude.add(wardrobePick);
    }
  };

  let composition = outfitHasTopAndBottom(owned, wardrobeById);
  if (!composition.hasTop) fillMissing("top", owned);
  composition = outfitHasTopAndBottom(owned, wardrobeById);
  if (!composition.hasBottom) fillMissing("bottom", owned);

  owned = removeDuplicateCoreItems(owned, wardrobeItems);
  owned = sortItemIdsByGarmentType(owned, wardrobeById);

  return {
    ownedItemIds: owned,
    isComplete: outfitHasTopAndBottom(owned, wardrobeById),
  };
}

/** Force locked/must-wear IDs into an outfit, replacing same garment type. */
function applyMustWearIds(
  ownedItemIds: string[],
  mustWearIds: string[],
  wardrobeById: Map<string, Record<string, unknown>>,
) {
  if (mustWearIds.length === 0) return ownedItemIds;

  let owned = [...ownedItemIds];

  for (const mustId of mustWearIds) {
    const mustItem = wardrobeById.get(mustId);
    if (!mustItem) continue;

    const mustType = getGarmentType(mustItem);
    owned = owned.filter((id) => {
      if (id === mustId) return true;
      const item = wardrobeById.get(id);
      if (!item) return false;
      const type = getGarmentType(item);
      if (mustType === "other") return true;
      return type !== mustType;
    });

    if (!owned.includes(mustId)) owned.push(mustId);
  }

  return sortItemIdsByGarmentType(owned, wardrobeById);
}

export async function outfitRoute(c: Context) {
  try {
    if (!HAS_AGNES_API_KEY) {
      return c.json(
        {
          ...agnesUnavailableResponse(
            "Agnes AI is not configured. Outfit generation cannot run until AGNES_API_KEY is set.",
          ),
        },
        503,
      );
    }

    const auth = await requireAuthUserId(c);
    if (auth.error) return auth.error;

    const body: unknown = await c.req.json();

    if (!isRecord(body)) {
      return c.json({ error: "Request body must be a JSON object" }, 400);
    }

    const userId = auth.userId;
    const occasion =
      typeof body.occasion === "string" ? body.occasion : undefined;
    const weather =
      typeof body.weather === "string" ? body.weather : undefined;
    const stylePreference =
      typeof body.stylePreference === "string"
        ? body.stylePreference
        : undefined;
    const mustWearItem =
      typeof body.mustWearItem === "string" ? body.mustWearItem : undefined;
    const mustWearItemIds = Array.isArray(body.mustWearItemIds)
      ? body.mustWearItemIds.filter(
          (id): id is string => typeof id === "string" && id.length > 0,
        )
      : [];
    const appearanceAnalysis = isRecord(body.appearanceAnalysis)
      ? body.appearanceAnalysis
      : null;

    if (!occasion || !weather || !stylePreference) {
      return c.json(
        {
          error: "Missing required fields: occasion, weather, stylePreference",
        },
        400,
      );
    }

    const wardrobeItemsWithImages = (await getUserWardrobeItems(userId)).map(
      (item) => (item.image_url ? resolveItemImage(item) : item),
    );

    if (wardrobeItemsWithImages.length === 0) {
      return c.json(
        {
          error: "No wardrobe items are available",
          details:
            "Add clothing items in the Wardrobe tab before generating outfits.",
        },
        422,
      );
    }

    const allowedWardrobeIds = wardrobeItemsWithImages.map((item) => item.id);
    const slimWardrobe = wardrobeItemsWithImages.map((item) =>
      slimWardrobeItem(item as Record<string, unknown>),
    );

    const wardrobeRecords = wardrobeItemsWithImages as Record<string, unknown>[];
    const inventory = summarizeWardrobe(wardrobeRecords);

    const resolvedMustWearIds = [
      ...new Set(
        mustWearItemIds.filter((id) => allowedWardrobeIds.includes(id)),
      ),
    ];

    // Fall back to name matching when only a free-text must-wear hint is sent.
    if (resolvedMustWearIds.length === 0 && mustWearItem) {
      const names = mustWearItem
        .split(",")
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean);
      for (const name of names) {
        const match = wardrobeItemsWithImages.find(
          (item) =>
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            item.name.toLowerCase() === name,
        );
        if (match?.id && !resolvedMustWearIds.includes(match.id)) {
          resolvedMustWearIds.push(match.id);
        }
      }
    }

    const mustWearSlim = resolvedMustWearIds
      .map((id) =>
        slimWardrobe.find((item) => item.id === id),
      )
      .filter(Boolean);

    const prompt = `
You are an AI fashion stylist for a wardrobe planning app.

Create 2 to 3 outfit suggestions using only the user's wardrobe.

Rules:
1. Only use wardrobe item IDs from the provided wardrobe list.
2. CRITICAL: Every outfit MUST include one item with garmentType "top" (or "dress") AND one item with garmentType "bottom" (or "dress"). Never return bottoms-only or tops-only outfits.
3. Each outfit needs a full look: top + bottom + shoes when possible. Do not return only pants, only jeans, or only one garment type.
4. Prefer exactly one primary top and exactly one bottom per outfit, plus shoes if available.
5. Never select two shirts, polos, T-shirts, or other primary tops for the same outfit.
6. An extra upper-body garment is allowed only when it is clearly outerwear such as a jacket, coat, blazer, cardigan, or overshirt.
7. CRITICAL: If must-wear item IDs are provided, EVERY outfit MUST include ALL of those exact IDs. Do not substitute different items for them. Build the rest of each outfit around those locked pieces.
8. Do not invent item IDs.
9. Do not suggest marketplace or shop items. Always set shopItemIds to [] and totalShopPrice to 0.
10. Use the garmentType field on each wardrobe item — do not ignore it.
11. Use the weather assessment to choose practical fabrics, layers, and footwear.
12. Use the photo's visible skin-tone, undertone, contrast, and recommended colours when choosing colour combinations.
13. In each reason, explain both the weather suitability and why the colours complement the photo analysis.
14. Return valid JSON only. No markdown.

User request:
Occasion: ${occasion}
Weather: ${weather}
Style preference: ${stylePreference}
Must-wear item IDs (required in every outfit): ${
      resolvedMustWearIds.length > 0
        ? JSON.stringify(resolvedMustWearIds)
        : "None"
    }
Must-wear items: ${
      mustWearSlim.length > 0 ? JSON.stringify(mustWearSlim, null, 2) : "None"
    }

Wardrobe inventory:
- Tops: ${inventory.tops}
- Bottoms: ${inventory.bottoms}
- Dresses: ${inventory.dresses}
- Shoes: ${inventory.shoes}
- Outerwear: ${inventory.outerwear}
- Other: ${inventory.other}

Photo skin-tone and styling analysis:
${appearanceAnalysis ? JSON.stringify(appearanceAnalysis, null, 2) : "No photo analysis provided"}

User wardrobe items (each has garmentType — respect it):
${JSON.stringify(slimWardrobe, null, 2)}

Return this exact JSON structure:
{
  "outfits": [
    {
      "name": "string",
      "ownedItemIds": ["string"],
      "shopItemIds": [],
      "totalShopPrice": 0,
      "reason": "string",
      "occasionFit": "Low | Medium | High",
      "weatherFit": "Low | Medium | High",
      "styleNotes": "string"
    }
  ]
}
`;

    let parsed: unknown;
    try {
      parsed = await askAgnesForOutfits(prompt);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Outfit generation failed";
      const status = message.includes("aborted") ? 504 : 502;
      return c.json(
        {
          error: status === 504 ? "Outfit generation timed out" : "AI outfit generation failed",
          details: message,
        },
        status,
      );
    }

    if (!isRecord(parsed) || !Array.isArray(parsed.outfits)) {
      return c.json(
        { error: "AI response did not include an outfits array" },
        500,
      );
    }

    const wardrobeById = new Map(
      wardrobeRecords
        .filter((item) => typeof item.id === "string")
        .map((item) => [item.id as string, item]),
    );

    const processOutfit = (outfit: Record<string, unknown>) => {
      const rawOwnedIds = getStringArray(outfit.ownedItemIds).filter((id) =>
        allowedWardrobeIds.includes(id),
      );

      const ensured = ensureTopAndBottom(rawOwnedIds, wardrobeRecords);
      const ownedItemIds = applyMustWearIds(
        ensured.ownedItemIds,
        resolvedMustWearIds,
        wardrobeById,
      );

      const reasonSuffix =
        !ensured.isComplete.hasTop || !ensured.isComplete.hasBottom
          ? " Note: this outfit could not be completed with both a top and bottom from your available items."
          : "";

      const sortedOwnedItemIds = sortItemIdsByGarmentType(
        ownedItemIds,
        wardrobeById,
      );
      const sortedOwnedItems = sortedOwnedItemIds
        .map((id) => wardrobeItemsWithImages.find((item) => item.id === id))
        .filter((item): item is (typeof wardrobeItemsWithImages)[number] =>
          Boolean(item),
        );

      return {
        ...outfit,
        ownedItemIds: sortedOwnedItemIds,
        shopItemIds: [],
        totalShopPrice: 0,
        ownedItems: sortedOwnedItems,
        shopItems: [],
        reason:
          typeof outfit.reason === "string"
            ? `${outfit.reason}${reasonSuffix}`
            : reasonSuffix.trim() || outfit.reason,
      };
    };

    const cleanedOutfits = parsed.outfits
      .filter(isRecord)
      .map(processOutfit)
      .filter((outfit) => {
        const { hasTop, hasBottom } = outfitHasTopAndBottom(
          outfit.ownedItemIds,
          wardrobeById,
        );
        return hasTop && hasBottom;
      });

    const finalOutfits =
      cleanedOutfits.length > 0
        ? cleanedOutfits
        : synthesizeOutfits(wardrobeRecords, 2)
            .filter(isRecord)
            .map(processOutfit)
            .filter((outfit) => {
              const { hasTop, hasBottom } = outfitHasTopAndBottom(
                outfit.ownedItemIds,
                wardrobeById,
              );
              return hasTop && hasBottom;
            });

    if (finalOutfits.length === 0) {
      return c.json(
        {
          error: "Could not build complete outfits",
          details:
            "Add at least one top and one bottom to your wardrobe so outfits can be generated.",
        },
        422,
      );
    }

    return c.json({
      outfits: finalOutfits,
    });
  } catch (error: unknown) {
    if (isAgnesTransportFailure(error)) {
      markAgnesUnavailable(
        error instanceof Error ? error.message : undefined,
      );
      return c.json(agnesUnavailableResponse(), 503);
    }
    return c.json(
      {
        error: "Server error",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      500,
    );
  }
}
