/**
 * The client PDF of a quote, made on the phone: the options (or the aircraft), the flights and the client price.
 * It never shows the Curator's mark-up, the net price, the company margin or the operator, so it can go straight
 * to the client from the share sheet (WhatsApp, email, Files).
 */
import { photoUrl } from "@/components/AircraftPhoto";
import { escapeHtml, shareHtmlAsPdf } from "./files";
import { money, refText } from "./format";
import { optionPhoto, optionSpecs, optionTitle, totalFlying, type OptionLeg, type QuoteData, type QuoteOption } from "./quoteTypes";

const e = escapeHtml;

function legRows(legs: OptionLeg[]) {
  if (!legs.length) return "";
  return `<table class="legs"><tr><th>Leg</th><th>Route</th><th>Date</th><th>Departs</th><th>Arrives</th><th>Flying</th></tr>${legs
    .map(
      (l) =>
        `<tr><td>${l.n}</td><td>${e(l.route)}</td><td>${e(l.date || "")}</td><td>${e(l.departs ? `${l.departs} LT` : "—")}</td><td>${e(
          l.arrives ? `${l.arrives}${l.dayOffset ? ` (+${l.dayOffset})` : ""} LT` : "—"
        )}</td><td>${e(l.flightTime ? `${l.estimated ? "≈ " : ""}${l.flightTime}` : "—")}</td></tr>`
    )
    .join("")}</table>`;
}

function optionBlock(o: QuoteOption, chosen: boolean) {
  const photo = photoUrl(optionPhoto(o));
  const plan = o.legPlan || [];
  const total = totalFlying(plan);
  return `<div class="opt${chosen ? " chosen" : ""}">
  <div class="opt-head"><span class="letter">Option ${e(o.letter)}</span>${o.recommended ? '<span class="tag">Recommended</span>' : ""}${chosen ? '<span class="tag ok">Chosen</span>' : ""}</div>
  <div class="opt-body">
    ${photo ? `<img class="photo" src="${e(photo)}" onerror="this.style.display='none'" />` : ""}
    <div class="opt-text">
      <div class="ac">${e(optionTitle(o))}</div>
      <div class="mu">${e(optionSpecs(o))}</div>
      ${total ? `<div class="mu">Flying time, all legs: ${e(total)}</div>` : ""}
      <div class="price">${e(money(o.clientTotal, o.currency, 2))}</div>
    </div>
  </div>
  ${legRows(plan)}
</div>`;
}

export function quoteHtml(q: QuoteData) {
  const opts = (q.options || []).filter((o) => !o.closed || o.letter === q.chosenOption);
  const isOptions = q.kind === "options" && (q.options || []).length > 1;
  const cur = q.price.currency;
  const legs = (q.legs || []).map((l) => ({ ...l, flightTime: l.flightTime || "", category: "", year: null, seats: null, lavatory: true, image: "" })) as OptionLeg[];
  const ref = refText(q.ref);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{margin:28px}
body{font-family:Helvetica,Arial,sans-serif;color:#1E2D44;font-size:12px;margin:0}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #C8973A;padding-bottom:12px;margin-bottom:16px}
.brand{font-size:20px;font-weight:700;letter-spacing:2px}.brand small{display:block;font-size:10px;letter-spacing:1px;color:#7a838d;font-weight:400}
h1{font-size:20px;margin:0 0 2px}.id{color:#7a838d;font-family:Menlo,monospace;font-size:11px}
.meta{width:100%;border-collapse:collapse;margin:0 0 14px}.meta td{padding:4px 0;vertical-align:top}.meta td:first-child{color:#7a838d;width:120px}
.opt{border:1px solid #e3e6ea;border-radius:10px;padding:12px;margin:0 0 12px;page-break-inside:avoid}.opt.chosen{border:2px solid #C8973A}
.opt-head{display:flex;gap:8px;align-items:center;margin-bottom:8px}.letter{font-weight:700;font-size:14px}
.tag{font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px;background:#F6EBD3;color:#8a6420}.tag.ok{background:#DDF1E6;color:#137F4E}
.opt-body{display:flex;gap:12px;align-items:flex-start}.photo{width:190px;height:115px;object-fit:cover;border-radius:8px;background:#f1efe9}
.opt-text{flex:1}.ac{font-size:15px;font-weight:700;margin-bottom:3px}.mu{color:#7a838d;margin-top:2px}.price{font-size:18px;font-weight:700;color:#A8741F;margin-top:8px}
table.legs{width:100%;border-collapse:collapse;margin-top:10px;font-size:11px}table.legs th{color:#7a838d;text-align:left;font-weight:600;border-bottom:1px solid #e3e6ea;padding:4px}
table.legs td{padding:5px 4px;border-bottom:1px solid #f0f1f3}
.total{display:flex;justify-content:space-between;border-top:2px solid #1E2D44;padding-top:8px;margin-top:6px;font-size:15px;font-weight:700}
.foot{margin-top:18px;color:#7a838d;font-size:10px;line-height:1.5}
</style></head><body>
<div class="top"><div class="brand">ORBAERO<small>PRIVATE AVIATION</small></div><div style="text-align:right"><h1>Charter quotation</h1><div class="id">${e(ref)}</div></div></div>
<table class="meta">
<tr><td>Prepared for</td><td>${e([q.client, q.owner && q.owner !== q.client ? q.owner : ""].filter(Boolean).join(" · ") || "—")}</td></tr>
<tr><td>Trip</td><td>${e(q.title || q.flight.route || "—")}</td></tr>
<tr><td>Departure</td><td>${e(q.departure || "—")}</td></tr>
<tr><td>Passengers</td><td>${q.pax ? e(String(q.pax)) : "—"}</td></tr>
<tr><td>Luggage</td><td>${e(q.flight.luggage || "—")}</td></tr>
<tr><td>Services</td><td>${e(q.flight.services || "—")}</td></tr>
${q.expires ? `<tr><td>Valid</td><td>${e(q.expires)}</td></tr>` : ""}
</table>
${
  isOptions
    ? `<h2 style="font-size:14px;margin:4px 0 10px">${opts.length > 1 ? `${opts.length} aircraft options` : "Your aircraft"}</h2>${opts.map((o) => optionBlock(o, o.letter === q.chosenOption)).join("")}`
    : `<div class="opt"><div class="ac">${e(q.flight.aircraft || "Aircraft")}</div>${legRows(legs)}<div class="total"><span>Total price</span><span>${e(money(q.price.client, cur, 2))}</span></div></div>`
}
<div class="foot">Prices are per option for the whole trip, in ${e(cur)}. Subject to aircraft availability at confirmation and to the charter agreement, which follows once the client accepts. Flying times marked ≈ are estimates.</div>
</body></html>`;
}

/** Makes the client PDF and opens the share sheet. */
export async function shareQuotePdf(q: QuoteData) {
  await shareHtmlAsPdf(quoteHtml(q), `Quote ${refText(q.ref) || q.id}.pdf`);
}
