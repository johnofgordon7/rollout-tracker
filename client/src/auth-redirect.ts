// MSAL redirect bridge: hands the sign-in response from the popup back to the main window.
import { broadcastResponseToMainFrame } from "@azure/msal-browser/redirect-bridge";

broadcastResponseToMainFrame().catch(() => { /* opened directly, not from a sign-in popup */ });
