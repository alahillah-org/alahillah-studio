// @alahillah/notifications: the request emails (EN/AR, HTML and plain text), shared by the api
// Worker's outbox dispatcher and the studio's /dev/emails preview (P1-13). Web Push is P2-05.
export { MESSAGES } from "./messages.ts";
export {
  isTemplateId,
  renderEmail,
  TEMPLATES,
  type RenderedEmail,
  type RequestEmailData,
  type RequestEmailType,
  type TemplateId,
} from "./render.ts";
export { SAMPLE_REQUESTS } from "./samples.ts";
export { escapeHtml, stripBidiControls } from "./text.ts";
