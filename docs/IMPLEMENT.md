# PROJECT: SMS — Smart AI Companion for Sree Murugan Stores ERP

Act as a senior AI engineer, full-stack architect and autonomous agent developer.

Analyse my existing Sree Murugan Stores ERP codebase and implement a powerful, multilingual, offline-first AI Agent named **SMS**.

SMS stands for the intelligent AI companion integrated throughout the Sree Murugan Stores ERP.

The assistant must understand the entire ERP codebase, its modules, workflows, database structure, business rules, APIs and available functionalities.

It must help the owner operate the ERP using natural language through both voice and text.

The ultimate goal is to allow the owner to describe a business task in ordinary language and let SMS understand, navigate and perform that task using the existing ERP functionality.

## 1. Core Vision — An ERP-Aware Autonomous AI Agent

SMS must not behave like a basic chatbot that only answers questions.

It should act as an intelligent operational agent capable of:

- Understanding the existing ERP application.
- Understanding the purpose of each module.
- Understanding available buttons, forms, tables, workflows and operations.
- Identifying which module is required for a particular task.
- Retrieving actual information from Supabase.
- Navigating the ERP interface when necessary.
- Executing available operations through authorized backend functions.
- Completing multi-step business workflows.
- Explaining errors and helping the user resolve them.

Example:

User: "Create a bill for two packets of Tata Salt and one Colgate toothpaste."

SMS should:
1. Understand the billing request.
2. Identify the billing module.
3. Search for the actual products.
4. Check their availability and prices.
5. Prepare the bill.
6. Display the bill details for confirmation.
7. Finalize the bill only after the required confirmation.
8. Return the invoice details.
 
Another example:

User: "Create a purchase order for all low-stock products from their respective suppliers."

SMS should:
1. Retrieve low-stock products.
2. Identify their assigned suppliers.
3. Group products by supplier.
4. Calculate the required quantities using existing business rules.
5. Prepare separate purchase orders.
6. Show the owner the proposed orders.
7. Request confirmation.
8. Create the approved purchase orders.
9. Display the results.

SMS must use the existing ERP workflows instead of inventing alternative business processes.

## 2. The Existing Codebase as SMS's Knowledge Source

This is one of the most important requirements.

The entire localhost ERP codebase should act as the primary knowledge source for SMS.

SMS should understand the application by analysing:

- Frontend source code.
- React components.
- Pages and routes.
- Navigation structure.
- Existing modules.
- Forms and input fields.
- Buttons and available actions.
- Backend APIs.
- Express routes and controllers.
- Database schemas.
- Supabase tables and relationships.
- Business logic.
- Validation rules.
- Existing workflows.
- Error handling.
- Project documentation.

### Codebase indexing and knowledge retrieval

Implement a codebase indexing mechanism that:

1. Scans approved project source directories.
2. Identifies important files and their responsibilities.
3. Extracts module descriptions and workflows.
4. Identifies API endpoints and their operations.
5. Understands database schemas and relationships.
6. Identifies existing business rules and validations.
7. Builds a searchable knowledge index.
8. Allows SMS to retrieve relevant codebase knowledge when answering a request.

Use an open-source local embedding model and a local vector database where semantic retrieval is useful.

Suggested technologies:
- sentence-transformers for local embeddings.
- FAISS or ChromaDB for local vector retrieval.
- Tree-sitter or suitable source-code parsers for code analysis.
- Local filesystem indexing with an explicit directory allowlist.

The index should be refreshed when relevant source files change.

IMPORTANT:
- Do not send private source code to external AI APIs.
- Never index `.env`, credentials, secrets, private keys, node_modules, build folders or unnecessary binary files.
- Keep codebase indexing separate from operational database access.
- Do not assume that merely indexing source code gives SMS permission to execute operations.
- The codebase knowledge index must be refreshable without retraining an LLM.

## 3. Autonomous ERP Task Execution

SMS should be capable of completing tasks by combining multiple existing ERP operations.

Build an ERP tool/action registry.

Each tool must define:
- Tool name.
- Description.
- Required parameters.
- Parameter types.
- Validation rules.
- Permission requirements.
- Confirmation requirements.
- Backend function or API to execute.
- Expected response format.

Examples:

| User request | SMS action |
|---|---|
| Create a bill | Search products, prepare and finalize billing |
| Show last 30 days' profit percentage | Retrieve sales and cost data and calculate profit percentage |
| Create purchase orders | Identify low-stock items and suppliers, prepare orders |
| Show pending orders | Retrieve customer orders |
| Update product stock | Execute validated inventory update |
| Find a product | Search inventory |
| Navigate to suppliers | Open supplier module |
| Start product picking | Create or retrieve picking session |

SMS must select the appropriate tools dynamically based on the user's request.

### Multi-step task planning

For complex tasks, SMS should:

1. Understand the user's goal.
2. Break the goal into smaller operations.
3. Identify the required ERP modules.
4. Retrieve the necessary data.
5. Validate dependencies.
6. Prepare an execution plan.
7. Ask for confirmation when necessary.
8. Execute operations in the correct order.
9. Verify successful completion.
10. Report the final result.

Do not allow the model to generate and execute arbitrary SQL or unrestricted terminal commands.

All operations must pass through validated backend functions.

## 4. Understanding Existing and Missing Features

SMS must operate within the capabilities and boundaries of the existing codebase.

There are two important situations.

### Situation A: The requested feature already exists

If the user asks for something supported by the existing ERP, SMS should identify the appropriate functionality and complete the task.

Example:

User: "Show me the profit percentage for the last 30 days."

If the ERP already contains the necessary sales and cost data, SMS should retrieve the information, calculate the correct result and display it.

### Situation B: The requested feature does not exist

If the user requests a functionality that is not implemented in the ERP:

1. Analyse the user's requirement.
2. Search the codebase for related modules, APIs and business logic.
3. Determine whether the task can be completed using existing capabilities.
4. If possible, combine existing operations safely.
5. If impossible, explain exactly which capability is missing.
6. Suggest how the functionality could be introduced into the ERP.

Example:

User: "Show me a customer loyalty points report."

If the ERP has no customer loyalty system, SMS should respond:

"Customer loyalty points are not currently implemented in this ERP. I can explain what is missing and suggest how to add this functionality."

### Important restriction

SMS must NOT automatically modify its own source code, create new database tables, install packages, invent APIs or modify application modules while serving ordinary ERP users.

Codebase analysis is allowed at runtime. Application development and source-code modification must remain a separate, explicitly authorized development workflow.

The owner-facing assistant should never pretend that a missing feature has been implemented.

## 5. Offline-First and Open-Source AI Architecture

This is a critical requirement.

I want the majority of SMS's features to work without internet connectivity and without paid AI APIs.

Prioritize locally hosted open-source models and tools.

### Recommended technology stack

**Speech recognition:**
- Faster-Whisper.
- Multilingual speech recognition.
- Tamil and English support.
- Test actual Tamil-English mixed speech.

**Natural-language understanding and reasoning:**
- Ollama.
- A suitable open-weight instruct model, such as Qwen.
- Select the model based on the available hardware and its verified licence.
- Use structured tool calling or constrained JSON outputs.

**Codebase knowledge retrieval:**
- Local sentence-transformers embedding model.
- FAISS or ChromaDB.
- Local source-code indexing.

**Tamil text-to-speech:**
- AI4Bharat Indic-TTS.

**English text-to-speech:**
- Piper with a suitable available voice.

**Backend:**
- Existing Node.js + Express backend.
- Python + FastAPI for AI processing.

**Database:**
- Existing Supabase PostgreSQL database.

Use local model files and local inference wherever possible.

Do not depend on:
- OpenAI paid APIs.
- Gemini paid APIs.
- Cloud-based speech recognition.
- Cloud-based text-to-speech.
- Paid embedding APIs.
- External LLM services for core functionality.

Verify model availability, licences and commercial-use restrictions before selecting models.

### Offline behaviour

When the internet is unavailable:

- SMS should still understand supported Tamil and English voice commands.
- SMS should still process text commands.
- SMS should still understand the indexed ERP codebase.
- SMS should still navigate the local ERP.
- SMS should still retrieve locally cached or locally available business data.
- SMS should still perform operations supported by the local backend and database connection.
- SMS should still provide spoken responses.
- SMS should clearly explain when an operation requires the cloud database or internet connectivity.

IMPORTANT: Supabase is cloud-hosted in this architecture. Therefore, do not falsely promise that cloud Supabase data or new online orders will remain accessible offline.

Design the system with a future local database cache or synchronization layer if full offline business operations are required. Do not introduce a second source of truth without designing conflict resolution and synchronization.

## 6. Tamil, English and Tanglish Support

SMS must understand natural speech and typed commands in:

- Tamil.
- English.
- Tanglish.

Examples:

English:
- "Create a bill for these products."
- "Show today's sales."
- "Create a purchase order."
- "What is my profit percentage for the last 30 days?"
- "Open inventory."

Tamil:
- "இன்றைய விற்பனை எவ்வளவு?"
- "புதிய பில் உருவாக்கு."
- "குறைந்த ஸ்டாக் உள்ள பொருட்களைக் காட்டு."

Tanglish:
- "Innaiku sales evlo?"
- "Indha product ku bill podu."
- "Low stock products ku purchase order create pannu."
- "Last 30 days profit percentage sollu."

Automatically identify the language and respond in the same language whenever possible.

Maintain product aliases and Tamil/Tanglish vocabulary where needed.

## 7. Voice and Text Interface

Create a modern floating assistant named SMS.

The assistant should be accessible throughout the Owner/Admin ERP.

Interface requirements:
- Floating SMS assistant button.
- Expandable chat panel.
- Voice recording button.
- Text input.
- Conversation history.
- Listening indicator.
- Processing indicator.
- Spoken response playback.
- Stop speaking control.
- Current language indicator.
- Task execution progress.
- Confirmation interface.
- Error notifications.

When SMS performs an operation, display what it is doing.

Example:

"Searching for low-stock products..."

"Identifying assigned suppliers..."

"Preparing purchase orders..."

"Waiting for your confirmation..."

"Purchase orders created successfully."

Provide clear visual feedback and do not falsely report success before the backend confirms the operation.

## 8. ERP Navigation and Interaction

SMS should understand the ERP navigation structure.

It should be able to:
- Open the dashboard.
- Navigate to inventory.
- Open supplier management.
- Navigate to billing.
- Open order management.
- Find specific products.
- Open relevant records.
- Guide the user through existing workflows.

Prefer direct navigation through React Router and existing application functions.

For data entry and operations, use existing backend APIs and validated business functions.

Do not rely on fragile screen-coordinate clicking or simulated mouse movement as the primary execution mechanism.

Use UI automation only when a genuine application integration is unavailable and only within explicitly authorized boundaries.

## 9. Product Picking Assistant

Integrate the invoice-based product picking functionality.

After a bill is generated:

1. Retrieve invoice items.
2. Retrieve product locations from Supabase.
3. Create or retrieve the picking session.
4. Guide the user through each product.
5. Announce the product quantity and rack/shelf location.
6. Accept voice or text confirmation.
7. Update picking progress.
8. Continue to the next item.
9. Display the final picking status.

Support:
- Next product.
- Previous product.
- Repeat location.
- Mark collected.
- Mark partially collected.
- Mark unavailable.
- Show remaining products.
- Find a specific product.

Never invent product locations or deduct inventory twice.

## 10. Security and Operational Restrictions

- Use existing authentication and authorization mechanisms.
- Validate all backend actions.
- Protect customer and business information.
- Never expose Supabase service-role credentials.
- Never allow unrestricted SQL execution.
- Never allow unrestricted shell execution.
- Never let an LLM bypass application permissions.
- Require confirmation for consequential operations.
- Validate stock, supplier, invoice and order information before modifications.
- Log important agent actions.
- Prevent duplicate bill and purchase order creation.
- Verify all database changes before reporting success.

## 11. Architecture and Deployment

Keep the system modular.

Suggested architecture:

- React + Vite: Owner ERP and SMS interface.
- Node.js + Express: ERP APIs and business operations.
- Python + FastAPI: AI processing service.
- Ollama: Local LLM inference.
- Faster-Whisper: Speech recognition.
- Indic-TTS and Piper: Speech generation.
- Local vector database: Codebase knowledge index.
- Supabase: Shared cloud database.

The Owner ERP and AI services should initially run on the shop computer.

The customer E-commerce application remains deployed publicly.

Both applications communicate through secure backend APIs and Supabase.

Do not expose localhost services publicly just to make the customer website communicate with the owner ERP.

Make the architecture Docker-compatible and deployment-ready.

## 12. Implementation Strategy

Do not attempt to build every feature simultaneously.

Follow these stages:

**Phase 1 — Codebase Understanding**
- Analyse the entire existing project.
- Identify modules, APIs, database tables and workflows.
- Build the codebase knowledge index.
- Create a structured ERP capability registry.

**Phase 2 — SMS Core Agent**
- Create the assistant interface.
- Implement text-based interaction.
- Integrate local LLM inference.
- Implement local knowledge retrieval.
- Implement deterministic intent handling.
- Build the backend tool registry.

**Phase 3 — ERP Operations**
- Integrate product search.
- Integrate billing.
- Integrate supplier operations.
- Integrate inventory.
- Integrate analytics.
- Integrate E-commerce orders.
- Implement multi-step workflows with confirmation and verification.

**Phase 4 — Voice**
- Integrate Faster-Whisper.
- Implement Tamil, English and Tanglish recognition.
- Integrate Tamil and English TTS.
- Implement voice command execution.

**Phase 5 — Product Picking**
- Integrate invoice-based picking sessions.
- Implement location retrieval.
- Implement collection tracking.
- Integrate voice-guided picking.

**Phase 6 — Offline Reliability**
- Test all local AI services without internet.
- Test local navigation and operations.
- Identify cloud-dependent features.
- Implement suitable local caching and synchronization if required.
- Test recovery after internet and application restarts.

**Phase 7 — Security and Deployment**
- Test authorization.
- Test database consistency.
- Test duplicate execution prevention.
- Test error recovery.
- Prepare Docker configurations and deployment documentation.

## 13. Final Expected Result

I want SMS to become an intelligent operational companion for Sree Murugan Stores.

It should understand the entire existing ERP codebase, know which features are available, understand the owner's natural-language requests and complete supported tasks by using the actual ERP modules and backend operations.

The owner should not need to manually navigate through multiple pages, search for buttons or understand complex workflows for routine tasks.

The owner should simply tell SMS what needs to be done.

**SMS should understand, plan, navigate, execute, verify and explain.**

Prioritize:
1. Offline functionality.
2. Open-source technologies.
3. Tamil, English and Tanglish understanding.
4. Accurate ERP operations.
5. Codebase-aware intelligence.
6. Secure autonomous task execution.
7. Future deployment compatibility.

Before modifying anything, inspect the complete existing codebase and provide an implementation plan based on the actual project structure.

Do not break existing modules, replace existing business logic, introduce unnecessary dependencies or use mock data as a substitute for real functionality.