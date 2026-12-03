// Pickup requests, shown inside Chat. A person with pickup switched on sends them; the admin answers them.
window.dashPickup = function ({ api, show, toast }) {
  const $ = (id) => document.getElementById(id);
  const LABEL = { pending: "Pending", accepted: "Accepted", declined: "Declined", picked_up: "Picked up", delivered: "Delivered", cancelled: "Cancelled" };
  const ACTIONS = {
    admin: { pending: [["accepted", "Accept"], ["declined", "Decline"]], accepted: [["picked_up", "Picked up"], ["declined", "Back out"]], picked_up: [["delivered", "Delivered"]] },
    guest: { pending: [["cancelled", "Cancel request"]] }
  };
  let role = "guest", names = {}, onBack = null, timer = 0, available = true;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const when = (iso) => new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  const money = (n) => "$" + Number(n).toFixed(2);
  async function post(op, body) {
    try { await api(op, { method: "POST", body }); }
    catch (e) { if (e.status !== 401) toast(e.message); }
    load(true);
  }
  const button = (text, cls, run) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", () => run(b)); return b; };
  // A one-field editor inside a card. The list isn't redrawn while one is open, so typing isn't lost.
  function editor(c, { label, value, type, save, saveText }) {
    $("pkItems").querySelectorAll(".pkedit").forEach((n) => n.remove());
    const box = el("div", "pkedit"), input = el("input", "chinput");
    input.type = type || "text"; input.placeholder = label; input.setAttribute("aria-label", label); input.value = value || "";
    if (type === "number") { input.min = "0"; input.step = "0.01"; input.inputMode = "decimal"; } else input.maxLength = 200;
    const row = el("div", "pkacts");
    row.append(button(saveText, "pri", (b) => { b.disabled = true; const v = input.value.trim(); box.remove(); save(v); }), button("Close", "", () => { box.remove(); load(); }));
    box.append(input, row); c.appendChild(box); input.focus();
  }

  function card(p) {
    const c = el("article", "pkcard");
    const top = el("div", "pktop");
    top.append(el("div", "nm", p.location), el("span", "pktag " + p.status, LABEL[p.status] || p.status));
    c.appendChild(top);
    if (role === "admin") c.appendChild(el("div", "cap", "From " + (names[p.chat] || "someone")));
    c.append(el("div", "cap", "Pick up " + when(p.pickup_at)), el("div", "pkitems", p.items));
    if (p.reply && p.status === "declined") c.appendChild(el("div", "pkreply", "Reason: " + p.reply));
    if (p.cost != null) c.appendChild(el("div", "pkcost" + (p.paid ? " paid" : ""), money(p.cost) + " · " + (p.paid ? "Paid" : "Unpaid")));
    if (p.order_number) c.appendChild(el("div", "cap", "Order #" + p.order_number.replace(/^#/, "")));
    const links = el("div", "pklinks");
    const map = el("a", "pklink", "Open in Maps"); map.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.location); map.target = "_blank"; map.rel = "noopener noreferrer";
    links.appendChild(map); c.appendChild(links);
    if (p.tracking_url && /^https?:\/\//i.test(p.tracking_url)) {
      const a = el("a", "pklink", "Track order"); a.href = p.tracking_url; a.target = "_blank"; a.rel = "noopener noreferrer"; links.appendChild(a);
    }
    const acts = ACTIONS[role][p.status];
    if (acts) {
      const row = el("div", "pkacts");
      acts.forEach(([status, text], i) => {
        row.appendChild(button(text, i === 0 && role === "admin" ? "pri" : "", (b) => {
          if (role === "admin" && status === "declined") return editor(c, { label: "Reason (optional)", saveText: text, save: (reply) => post("pickup_status", { id: p.id, status, reply }) });
          b.disabled = true; post("pickup_status", { id: p.id, status });
        }));
      });
      c.appendChild(row);
    }
    if (role === "admin" && ["accepted", "picked_up", "delivered"].includes(p.status)) {
      const row = el("div", "pkacts");
      row.appendChild(button(p.cost == null ? "Add cost" : "Edit cost", "", () => editor(c, { label: "Order cost", type: "number", value: p.cost, saveText: "Save cost", save: (cost) => post("pickup_money", { id: p.id, cost }) })));
      if (p.cost != null) row.appendChild(button(p.paid ? "Mark unpaid" : "Mark paid", "", (b) => { b.disabled = true; post("pickup_money", { id: p.id, paid: !p.paid }); }));
      c.appendChild(row);
    }
    return c;
  }

  function paintAvailable(on) {
    available = on;
    const sw = $("pkAvail"); sw.hidden = role !== "admin"; sw.textContent = on ? "Available" : "Unavailable";
    sw.classList.toggle("pri", on); sw.setAttribute("aria-pressed", on ? "true" : "false");
    $("pkNew").disabled = !on;
  }

  async function load(force) {
    try {
      const j = await api("pickups");
      const box = $("pkItems");
      paintAvailable(j.available);
      if (force !== true && box.querySelector(".pkedit")) return;
      box.textContent = "";
      if (role === "guest" && !j.available) box.appendChild(el("div", "pknote", "Pickups are unavailable right now."));
      if (j.owed > 0) box.appendChild(el("div", "pknote", (role === "admin" ? "Owed to you: " : "You owe: ") + money(j.owed)));
      if (!j.pickups.length) box.appendChild(el("div", "chempty", "No pickup requests yet."));
      // Requests still in progress go first.
      const done = (p) => (ACTIONS.admin[p.status] ? 0 : 1);
      j.pickups.sort((a, b) => done(a) - done(b) || (done(a) ? b.id - a.id : Date.parse(a.pickup_at) - Date.parse(b.pickup_at)));
      j.pickups.forEach((p) => box.appendChild(card(p)));
    } catch (e) { if (e.status !== 401) toast(e.message); }
  }

  function view(form) { $("pkForm").hidden = !form; $("pkItems").hidden = form; $("pkNew").hidden = form || role !== "guest"; }
  function stop() { clearInterval(timer); timer = 0; }

  $("pkBack").addEventListener("click", () => { if (!$("pkForm").hidden) view(false); else { stop(); onBack(); } });
  $("pkAvail").addEventListener("click", async () => {
    $("pkAvail").disabled = true;
    await post("pickup_available", { available: !available });
    $("pkAvail").disabled = false;
  });
  $("pkNew").addEventListener("click", () => {
    ["pkLoc", "pkWhat", "pkWhen", "pkOrder", "pkUrl"].forEach((id) => { $(id).value = ""; });
    $("pkErr").textContent = ""; view(true);
  });
  $("pkSend").addEventListener("click", async () => {
    const err = (m) => { $("pkErr").textContent = m; };
    const location = $("pkLoc").value.trim(), items = $("pkWhat").value.trim(), at = $("pkWhen").value;
    if (!location) return err("Add the pickup location");
    if (!items) return err("Add what was ordered");
    if (!at) return err("Pick a pickup time");
    $("pkSend").disabled = true; err("");
    try {
      await api("pickup_create", { method: "POST", body: { location, items, pickup_at: new Date(at).toISOString(), order_number: $("pkOrder").value, tracking_url: $("pkUrl").value } });
      toast("Request sent"); view(false); load();
    } catch (e) { err(e.message); }
    $("pkSend").disabled = false;
  });

  return {
    stop,
    open(opts) {
      role = opts.role; names = opts.names || {}; onBack = opts.back;
      $("pkItems").textContent = ""; $("pkAvail").hidden = true;
      show("chPick"); view(false); load();
      stop(); timer = setInterval(load, 15000);
    },
    // The "Pickups" tab in the admin's chat list. Returns null when there is nothing to show.
    async tab(chats, openTab) {
      let list, on;
      try { ({ pickups: list, available: on } = await api("pickups")); } catch (e) { return null; }
      if (!list.length && !chats.some((c) => c.pickup)) return null;
      const waiting = list.filter((p) => p.status === "pending").length;
      const active = list.filter((p) => p.status === "accepted" || p.status === "picked_up").length;
      const b = el("button", "chrow"); b.type = "button";
      const av = el("div", "chav"); av.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/></svg>';
      const mid = el("div", "mid");
      mid.append(el("div", "nm", "Pickups"), el("div", "pv", waiting ? waiting + " waiting for you" : active ? active + " in progress" : on ? "Nothing waiting" : "You're unavailable"));
      b.append(av, mid);
      if (waiting) { const d = el("i", "dot"); d.setAttribute("aria-label", "New request"); b.appendChild(d); }
      b.addEventListener("click", openTab);
      return b;
    }
  };
};
