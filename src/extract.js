const Anthropic = require('@anthropic-ai/sdk');
const config = require('./config');

const client = new Anthropic({ apiKey: config.anthropicApiKey });

const SYSTEM_PROMPT = `You are a receipt parser. Extract all line items, tax, and total from the receipt image.
Decode any abbreviations in item names to their full readable names.
Map each item to the most appropriate category from the provided list.

Respond with ONLY valid JSON matching this schema:
{
  "store_name": "string",
  "date": "YYYY-MM-DD",
  "items": [
    {
      "name": "decoded readable item name",
      "amount": <cents as positive integer, e.g. 499 for $4.99>,
      "category": "exact category name from the list",
      "original_text": "raw text from receipt"
    }
  ],
  "tax": <cents as positive integer>,
  "total": <cents as positive integer>
}

Rules:
- amounts are positive integers in cents (e.g. $4.99 = 499)
- "date" must be YYYY-MM-DD format; use today's date if not visible
- decode abbreviations: "GV OG EX VG OL OIL" → "Great Value Organic Extra Virgin Olive Oil"
- map each item to the single best-matching category from the provided list
- if no category fits, use "Uncategorized"
- include ALL items, discounts (as negative amounts), deposits, etc.
- tax is separate from items
- total should equal sum of all item amounts + tax`;

async function extractReceipt(imageBuffer, mediaType, categories) {
  const categoryList = categories
    .map((c) => `  - ${c.group}: ${c.name}`)
    .join('\n');

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mediaType,
              data: imageBuffer.toString('base64'),
            },
          },
          {
            type: 'text',
            text: `Categories available in my budget:\n${categoryList}\n\nExtract all items from this receipt.`,
          },
        ],
      },
    ],
  });

  const text = response.content[0].text;
  // Strip markdown code fences if present
  const jsonStr = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  return JSON.parse(jsonStr);
}

module.exports = { extractReceipt };
