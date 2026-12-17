# Implement SMS — AI Voice-Guided Product Picking Assistant

Act as a senior full-stack developer and AI engineer. Implement a voice-guided product picking assistant named **SMS** inside my existing Sree Murugan Stores ERP.

## Objective

Whenever a customer bill is successfully created, SMS should automatically analyse the invoice, identify all the products and their quantities, retrieve their physical rack locations from the database, and guide the billing employee through collecting each product using voice commands.

The employee should not need to manually search for products or remember their rack locations.

## 1. Automatic Invoice Analysis

When a bill is generated successfully:

1. Retrieve the invoice ID and invoice details.
2. Extract all product names, product IDs and quantities.
3. Retrieve the corresponding physical rack locations from Supabase.
4. Create a product-picking session associated with that invoice.
5. Start the SMS voice-guided picking workflow.

Example invoice:

- 2 × Sunflower Oil
- 1 × Ponni Rice
- 3 × Tata Salt
- 1 × Colgate Toothpaste

SMS should automatically identify these four products and prepare the picking sequence.

## 2. Voice-Guided Product Picking

SMS should guide the employee one product at a time.

Example interaction:

**SMS:** "Your bill is ready. Let's collect the products."

**SMS:** "Please collect 2 packets of Sunflower Oil from the 2nd Rack."

Employee: "Collected."

**SMS:** "Great! Now collect 1 packet of Ponni Rice from the 5th Rack."

Employee: "Collected."

**SMS:** "Next, collect 3 packets of Tata Salt from the 1st Rack."

Continue until every product has been collected.

After completion:

**SMS:** "All products have been collected successfully. Your order is ready."

## 3. Voice Commands

SMS must understand Tamil, English and Tanglish commands.

Examples:

English:
- "Collected."
- "Next product."
- "Previous product."
- "Repeat the location."
- "Where is Tata Salt?"
- "How many products are remaining?"
- "Mark this product as unavailable."
- "Skip this product."

Tamil:
- "எடுத்தாச்சு."
- "அடுத்த பொருள்."
- "மீண்டும் சொல்லுங்கள்."
- "இந்த பொருள் எங்கே இருக்கு?"

Tanglish:
- "Eduthachu."
- "Next product sollu."
- "Indha product enga irukku?"
- "Repeat pannunga."
- "Innum ethana products pending?"

The assistant should understand the command and respond naturally in the same language whenever possible.

## 4. Product Location Retrieval

Every product must have its actual physical storage location stored in Supabase.

Use existing inventory fields if they already exist. Otherwise, implement a suitable product-location structure containing:

- Product ID.
- Rack number.
- Shelf number (optional).
- Aisle number (optional).
- Additional location details (optional).

Example:

| Product | Rack |
|---|---|
| Sunflower Oil | Rack 2 |
| Ponni Rice | Rack 5 |
| Tata Salt | Rack 1 |
| Colgate Toothpaste | Rack 3 |

Never invent or guess product locations.

If a product does not have a recorded location, SMS must clearly say:

"I couldn't find a registered rack location for this product. Please locate it manually or update its inventory location."

## 5. Picking Interface

Create a dedicated picking interface within the SMS assistant.

Display:

- Invoice number.
- Total number of products.
- Current product name.
- Required quantity.
- Rack and shelf location.
- Collection status.
- Number of products collected.
- Number of products remaining.
- Overall picking progress.

Include buttons for:
- Mark as Collected.
- Next Product.
- Previous Product.
- Repeat Location.
- Mark as Unavailable.

The interface should update immediately when the employee confirms a product.

## 6. Open-Source and Offline-First Voice Processing

Prioritize open-source technologies and local processing.

Use:

- Faster-Whisper for speech recognition.
- AI4Bharat Indic-TTS for Tamil voice generation.
- Piper for English TTS where suitable.
- Ollama with an appropriate local model if natural-language understanding requires an LLM.
- Python + FastAPI for the separate local AI service.

The system should work offline for voice recognition, command processing and speech generation once the models are installed.

Do not depend on paid speech recognition or TTS APIs.

If voice processing fails, allow the employee to control the picking process using the on-screen buttons.

## 7. Picking Logic and Inventory Safety

- Create picking sessions only after successful invoice generation.
- Prevent duplicate picking sessions for the same invoice.
- Track each product independently.
- Support pending, partially collected, collected and unavailable statuses.
- Allow the employee to repeat, skip or revisit products.
- Preserve picking progress if the page is refreshed.
- Associate every picking action with the correct invoice.
- Do not deduct stock again when an employee marks a product as collected.
- Inventory deduction must remain controlled by the existing billing logic.
- Verify backend updates before announcing success.

## 8. Technical Integration

First inspect the existing project structure.

Reuse the existing:
- React + Vite frontend.
- Node.js + Express backend.
- Supabase database.
- Authentication and authorization.
- Inventory and billing modules.

Do not create duplicate systems or unnecessarily redesign existing modules.

Keep SMS modular and integrate it with the existing ERP architecture.

Ensure the solution is compatible with the future deployment of the customer E-commerce website and the localhost Owner ERP.

## 9. Expected Result

After generating a customer bill, SMS should automatically analyse its products and guide the employee through collecting every item from its registered physical rack location.

The employee should be able to interact naturally through Tamil, English or Tanglish voice commands.

**SMS must function as a reliable, offline-first, voice-guided product-picking companion for Sree Murugan Stores.**

Before implementation, inspect the existing codebase and identify the correct invoice-generation event, product-location fields and backend integration points. Implement the feature using actual database records, not mock data.