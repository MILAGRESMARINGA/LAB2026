import {createWhatsAppCodeHandler} from "./handler.ts";

// Auth uses signed webhook requests. It does not send a user JWT to this endpoint.
Deno.serve(createWhatsAppCodeHandler(name=>Deno.env.get(name)));
