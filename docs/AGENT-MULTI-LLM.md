# Multi-LLM — OpenAI + Gemini (pilot, 2026-12-12)

The paid ChatGPT and Google AI subscriptions do not by themselves prove an API balance or a free API tier. No new API charge is authorized. No secret belongs in this file, issue, frontend, test fixture, log or patch.

## OpenAI
- Owner: check the benefit in ChatGPT billing or https://platform.openai.com/settings/organization/billing/overview and confirm the linked API organization and actual credit grants.
- For zero additional spend, use an organization without a paid funding source, purchased credits or auto recharge. Verify the model entitlement and credit expiry. A project budget alone is not a hard provider billing cap.
- The existing positive per-task authorization remains unchanged; a nominal API consumption budget covered by verified promotional grants still needs owner authorization. Do not activate automatic paid calls.

## Gemini
- Owner: https://aistudio.google.com/projects and https://aistudio.google.com/rate-limit. Confirm a dedicated LABGAME project on Free tier, with no linked Cloud Billing account or prepaid paid-tier balance. Google AI Pro/Ultra subscription is not an external API billing entitlement.
- Model for the first pilot: gemini-3.8-flash (standard text, fixed endpoint, no grounding/tools). Verify availability on the actual project. Do not upgrade billing or switch to an unverified model if a quota or access error occurs.
- Free-tier prompts may be used to improve Google's products. Only public, reviewed LAB2026 source and public owner issues are in scope. Never send private user records, credentials, copyrighted private corpus, or private CI logs. Review the exact public issue and source before the first pilot.
- Set the dedicated project's API key as a GitHub Actions secret named GEMINI_API_KEY, not a repository variable. Only after verifying the billing isolation and data-use policy, set repository Actions variable LAB_GEMINI_FREE_ONLY_CONFIRMED=true. This flag is an operator attestation, not provider-side billing proof. Remove it before any change to the project's billing settings.
- The manual workflow provider input is gemini; supply an existing verified public owner issue number, with both approved_spend_usd and approved_spend_brl equal to 0. The trusted execution branch must first contain this reviewed implementation. No automated fallback or scheduled dispatch is enabled.
- The runner checks public repository status, the owner, zero budgets, the key and the attestation. It preserves the exact-edit allowlist, token/byte caps, separate secret-free verification and draft PR publication. It reports provider/model in the patch artifact. No inference is sent by the offline tests.
- Validate a single low-risk public UI issue, inspect the resulting GitHub Actions evidence and the provider usage panel, and confirm no incremental bill. Quota/eligibility errors stop the attempt. Only after that consider controlled scheduling and a second provider.

Official references:
- https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions
- https://ai.google.dev/gemini-api/docs/google-ai-plans
- https://aistudio.google.com/docs/billing
- https://aistudio.google.com/docs/pricing#gemini-3-8-flash
- https://aistudio.google.com/api-reference/generate-content

This PR is not evidence of a configured account, credit grant, provider call, autonomous worker, CI success or production deployment.
